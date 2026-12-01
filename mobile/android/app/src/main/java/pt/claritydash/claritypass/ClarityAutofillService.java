package pt.claritydash.claritypass;

import android.app.PendingIntent;
import android.app.assist.AssistStructure;
import android.content.Intent;
import android.os.CancellationSignal;
import android.service.autofill.AutofillService;
import android.service.autofill.Dataset;
import android.service.autofill.FillCallback;
import android.service.autofill.FillContext;
import android.service.autofill.FillRequest;
import android.service.autofill.FillResponse;
import android.service.autofill.SaveCallback;
import android.service.autofill.SaveInfo;
import android.service.autofill.SaveRequest;
import android.text.InputType;
import android.view.View;
import android.view.ViewStructure;
import android.view.autofill.AutofillId;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Serviço de preenchimento automático do Android: sugere logins do ClarityPass noutras apps e
 * em browsers, e oferece guardar novos logins. Os valores só são entregues depois de
 * autenticação biométrica / PIN do dispositivo (AutofillAuthActivity).
 */
public class ClarityAutofillService extends AutofillService {
    static final String ENTRIES = "autofill_entries.bin";
    static final String PENDING = "autofill_pending.bin";

    /** Campos detetados num ecrã. */
    static class Parsed {
        final List<AutofillId> usernames = new ArrayList<>();
        final List<AutofillId> passwords = new ArrayList<>();
        final List<String> usernameValues = new ArrayList<>();
        final List<String> passwordValues = new ArrayList<>();
        String webDomain = null;
    }

    private static final String[] USER_HINTS = {"user", "email", "e-mail", "login", "account", "conta", "utilizador", "usuario", "identifier", "phone", "nif"};
    private static final String[] PASS_HINTS = {"password", "passwd", "pass", "senha", "pwd", "pin"};

    static Parsed parse(AssistStructure structure) {
        Parsed p = new Parsed();
        for (int i = 0; i < structure.getWindowNodeCount(); i++) {
            walk(structure.getWindowNodeAt(i).getRootViewNode(), p);
        }
        return p;
    }

    private static boolean containsAny(String s, String[] words) {
        if (s == null) return false;
        String l = s.toLowerCase(Locale.ROOT);
        for (String w : words) if (l.contains(w)) return true;
        return false;
    }

    private static void walk(AssistStructure.ViewNode node, Parsed p) {
        if (node.getWebDomain() != null && p.webDomain == null) p.webDomain = node.getWebDomain();
        AutofillId id = node.getAutofillId();
        if (id != null && node.getAutofillType() == View.AUTOFILL_TYPE_TEXT && node.getVisibility() == View.VISIBLE) {
            String[] hints = node.getAutofillHints();
            String hintStr = hints == null ? "" : Arrays.toString(hints);
            int it = node.getInputType();
            int variation = it & InputType.TYPE_MASK_VARIATION;
            boolean isPassClass = (it & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT
                    && (variation == InputType.TYPE_TEXT_VARIATION_PASSWORD || variation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD
                    || variation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
            boolean isNumPass = (it & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_NUMBER && variation == InputType.TYPE_NUMBER_VARIATION_PASSWORD;
            String html = "";
            ViewStructure.HtmlInfo hi = node.getHtmlInfo();
            if (hi != null && hi.getAttributes() != null) {
                for (android.util.Pair<String, String> a : hi.getAttributes()) html += " " + a.first + "=" + a.second;
            }
            String text = hintStr + " " + node.getIdEntry() + " " + node.getHint() + " " + html;
            String value = node.getAutofillValue() != null && node.getAutofillValue().isText() ? node.getAutofillValue().getTextValue().toString() : "";
            boolean isEmailVar = variation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || variation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS;
            if (isPassClass || isNumPass || html.contains("type=password") || hintStr.contains(View.AUTOFILL_HINT_PASSWORD)
                    || (containsAny(text, PASS_HINTS) && !containsAny(hintStr, new String[]{"user", "email"}))) {
                if (!html.contains("type=hidden")) {
                    p.passwords.add(id);
                    p.passwordValues.add(value);
                }
            } else if (isEmailVar || hintStr.contains(View.AUTOFILL_HINT_USERNAME) || hintStr.contains(View.AUTOFILL_HINT_EMAIL_ADDRESS)
                    || html.contains("type=email") || containsAny(text, USER_HINTS)) {
                p.usernames.add(id);
                p.usernameValues.add(value);
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) walk(node.getChildAt(i), p);
    }

    private static String baseDomain(String host) {
        if (host == null) return "";
        host = host.toLowerCase(Locale.ROOT).replaceFirst("^www\\.", "");
        String[] parts = host.split("\\.");
        if (parts.length <= 2) return host;
        int n = host.matches(".*\\.(co|com|org|net|gov|edu|ac)\\.[a-z]{2}$") ? 3 : 2;
        return String.join(".", Arrays.copyOfRange(parts, parts.length - n, parts.length));
    }

    private static String hostOf(String url) {
        try {
            if (!url.matches("^[a-zA-Z][a-zA-Z0-9+.-]*://.*")) url = "https://" + url;
            String h = new java.net.URI(url).getHost();
            return h == null ? "" : h.toLowerCase(Locale.ROOT).replaceFirst("^www\\.", "");
        } catch (Exception e) {
            return "";
        }
    }

    private static final Set<String> IGNORED = new HashSet<>(Arrays.asList("com", "org", "net", "android", "app", "apps", "mobile", "client", "www", "pt", "br", "co", "uk", "io", "main", "prod", "release"));

    /** Logins que correspondem ao domínio web ou à app (por nome do pacote). */
    static List<JSONObject> matches(JSONArray entries, String webDomain, String pkg) {
        List<JSONObject> out = new ArrayList<>();
        String bd = webDomain != null ? baseDomain(webDomain) : null;
        Set<String> pkgTokens = new HashSet<>();
        if (pkg != null) for (String t : pkg.toLowerCase(Locale.ROOT).split("[._]")) if (t.length() >= 3 && !IGNORED.contains(t)) pkgTokens.add(t);
        for (int i = 0; i < entries.length(); i++) {
            JSONObject e = entries.optJSONObject(i);
            if (e == null) continue;
            JSONArray urls = e.optJSONArray("urls");
            boolean ok = false;
            for (int j = 0; urls != null && j < urls.length() && !ok; j++) {
                String u = urls.optString(j, "");
                if (u.startsWith("androidapp://")) {
                    ok = pkg != null && webDomain == null && u.substring(13).equals(pkg);
                    continue;
                }
                String h = hostOf(u);
                if (h.isEmpty()) continue;
                if (bd != null) ok = baseDomain(h).equals(bd);
                else {
                    String name = baseDomain(h).split("\\.")[0];
                    ok = name.length() >= 3 && pkgTokens.contains(name);
                }
            }
            if (ok) out.add(e);
        }
        return out;
    }

    static RemoteViews presentation(String pkg, String title, String subtitle) {
        RemoteViews rv = new RemoteViews(pkg, R.layout.autofill_item);
        rv.setTextViewText(R.id.title, title);
        rv.setTextViewText(R.id.subtitle, subtitle == null ? "" : subtitle);
        return rv;
    }

    @Override
    public void onFillRequest(FillRequest request, CancellationSignal cancellationSignal, FillCallback callback) {
        try {
            List<FillContext> contexts = request.getFillContexts();
            AssistStructure structure = contexts.get(contexts.size() - 1).getStructure();
            String pkg = structure.getActivityComponent().getPackageName();
            if (getPackageName().equals(pkg)) { callback.onSuccess(null); return; }
            Parsed p = parse(structure);
            if (p.passwords.isEmpty() && p.usernames.isEmpty()) { callback.onSuccess(null); return; }

            FillResponse.Builder resp = new FillResponse.Builder();
            int added = 0;
            String json = SecureStore.read(this, ENTRIES);
            JSONArray entries = json == null ? new JSONArray() : new JSONArray(json);
            List<JSONObject> found = matches(entries, p.webDomain, pkg);
            ArrayList<AutofillId> ids = new ArrayList<>();
            ids.addAll(p.usernames);
            ids.addAll(p.passwords);
            for (JSONObject e : found) {
                if (added >= 8) break;
                RemoteViews rv = presentation(getPackageName(), e.optString("name"), e.optString("username"));
                Intent auth = new Intent(this, AutofillAuthActivity.class)
                        .putExtra(AutofillAuthActivity.EXTRA_ENTRY_ID, e.optString("id"))
                        .putParcelableArrayListExtra(AutofillAuthActivity.EXTRA_USER_IDS, new ArrayList<>(p.usernames))
                        .putParcelableArrayListExtra(AutofillAuthActivity.EXTRA_PASS_IDS, new ArrayList<>(p.passwords));
                PendingIntent pi = PendingIntent.getActivity(this, 1000 + added, auth,
                        PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_MUTABLE);
                Dataset.Builder ds = new Dataset.Builder(rv);
                for (AutofillId id : ids) ds.setValue(id, null, rv);
                ds.setAuthentication(pi.getIntentSender());
                resp.addDataset(ds.build());
                added++;
            }
            if (added == 0 && !entries.toString().equals("[]") ) {
                // sem correspondências: abre a app para pesquisar
                RemoteViews rv = presentation(getPackageName(), "ClarityPass", "Abrir o cofre");
                Intent open = new Intent(this, AutofillAuthActivity.class)
                        .putExtra(AutofillAuthActivity.EXTRA_PICK, true)
                        .putExtra(AutofillAuthActivity.EXTRA_DOMAIN, p.webDomain != null ? p.webDomain : pkg)
                        .putParcelableArrayListExtra(AutofillAuthActivity.EXTRA_USER_IDS, new ArrayList<>(p.usernames))
                        .putParcelableArrayListExtra(AutofillAuthActivity.EXTRA_PASS_IDS, new ArrayList<>(p.passwords));
                PendingIntent pi = PendingIntent.getActivity(this, 999, open, PendingIntent.FLAG_CANCEL_CURRENT | PendingIntent.FLAG_MUTABLE);
                Dataset.Builder ds = new Dataset.Builder(rv);
                for (AutofillId id : ids) ds.setValue(id, null, rv);
                ds.setAuthentication(pi.getIntentSender());
                resp.addDataset(ds.build());
                added++;
            }
            if (!p.passwords.isEmpty()) {
                int type = SaveInfo.SAVE_DATA_TYPE_PASSWORD | (p.usernames.isEmpty() ? 0 : SaveInfo.SAVE_DATA_TYPE_USERNAME);
                AutofillId[] req = p.passwords.toArray(new AutofillId[0]);
                SaveInfo.Builder si = new SaveInfo.Builder(type, req);
                if (!p.usernames.isEmpty()) si.setOptionalIds(p.usernames.toArray(new AutofillId[0]));
                resp.setSaveInfo(si.build());
                added++;
            }
            callback.onSuccess(added == 0 ? null : resp.build());
        } catch (Exception e) {
            callback.onSuccess(null);
        }
    }

    @Override
    public void onSaveRequest(SaveRequest request, SaveCallback callback) {
        try {
            List<FillContext> contexts = request.getFillContexts();
            AssistStructure structure = contexts.get(contexts.size() - 1).getStructure();
            String pkg = structure.getActivityComponent().getPackageName();
            Parsed p = parse(structure);
            String password = "";
            for (String v : p.passwordValues) if (!v.isEmpty()) password = v; // a última (nova) password
            String username = "";
            for (String v : p.usernameValues) if (!v.isEmpty()) { username = v; break; }
            if (password.isEmpty()) { callback.onSuccess(); return; }
            String existing = SecureStore.read(this, PENDING);
            JSONArray arr = existing == null ? new JSONArray() : new JSONArray(existing);
            JSONObject o = new JSONObject();
            o.put("username", username);
            o.put("password", password);
            o.put("url", p.webDomain != null ? "https://" + p.webDomain : "androidapp://" + pkg);
            o.put("name", p.webDomain != null ? p.webDomain : appLabel(pkg));
            o.put("time", System.currentTimeMillis());
            arr.put(o);
            SecureStore.write(this, PENDING, arr.toString());
            callback.onSuccess();
        } catch (Exception e) {
            callback.onFailure("Não foi possível guardar: " + e.getMessage());
        }
    }

    private String appLabel(String pkg) {
        try {
            return getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0)).toString();
        } catch (Exception e) {
            return pkg;
        }
    }
}
