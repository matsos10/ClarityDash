package pt.claritydash.claritypass;

import android.app.AlertDialog;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.service.autofill.Dataset;
import android.view.WindowManager;
import android.view.autofill.AutofillId;
import android.view.autofill.AutofillManager;
import android.view.autofill.AutofillValue;
import android.widget.RemoteViews;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Pede biometria / PIN do dispositivo antes de entregar um login ao preenchimento automático. */
public class AutofillAuthActivity extends AppCompatActivity {
    static final String EXTRA_ENTRY_ID = "entryId";
    static final String EXTRA_USER_IDS = "userIds";
    static final String EXTRA_PASS_IDS = "passIds";
    static final String EXTRA_PICK = "pick";
    static final String EXTRA_DOMAIN = "domain";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        int authenticators = Build.VERSION.SDK_INT >= 30
                ? BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                : BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL;
        BiometricPrompt prompt = new BiometricPrompt(this, ContextCompat.getMainExecutor(this), new BiometricPrompt.AuthenticationCallback() {
            @Override
            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                onAuthenticated();
            }

            @Override
            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                setResult(RESULT_CANCELED);
                finish();
            }
        });
        BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("ClarityPass")
                .setSubtitle("Confirme a sua identidade para preencher")
                .setAllowedAuthenticators(authenticators)
                .build();
        if (BiometricManager.from(this).canAuthenticate(authenticators) == BiometricManager.BIOMETRIC_SUCCESS) {
            prompt.authenticate(info);
        } else {
            // sem bloqueio de ecrã configurado: por segurança, abre a app em vez de preencher
            startActivity(new Intent(this, MainActivity.class));
            setResult(RESULT_CANCELED);
            finish();
        }
    }

    private void onAuthenticated() {
        try {
            String json = SecureStore.read(this, ClarityAutofillService.ENTRIES);
            JSONArray entries = json == null ? new JSONArray() : new JSONArray(json);
            if (getIntent().getBooleanExtra(EXTRA_PICK, false)) {
                pick(entries);
                return;
            }
            String id = getIntent().getStringExtra(EXTRA_ENTRY_ID);
            for (int i = 0; i < entries.length(); i++) {
                JSONObject e = entries.getJSONObject(i);
                if (e.optString("id").equals(id)) { deliver(e); return; }
            }
        } catch (Exception ignored) { }
        setResult(RESULT_CANCELED);
        finish();
    }

    private void pick(JSONArray entries) throws Exception {
        List<JSONObject> list = new ArrayList<>();
        List<String> labels = new ArrayList<>();
        for (int i = 0; i < entries.length(); i++) {
            JSONObject e = entries.getJSONObject(i);
            list.add(e);
            String u = e.optString("username");
            labels.add(e.optString("name") + (u.isEmpty() ? "" : "  ·  " + u));
        }
        new AlertDialog.Builder(this)
                .setTitle("Escolha o login")
                .setItems(labels.toArray(new String[0]), (d, which) -> deliver(list.get(which)))
                .setOnCancelListener(d -> { setResult(RESULT_CANCELED); finish(); })
                .show();
    }

    private void deliver(JSONObject e) {
        ArrayList<AutofillId> users = getIntent().getParcelableArrayListExtra(EXTRA_USER_IDS);
        ArrayList<AutofillId> passes = getIntent().getParcelableArrayListExtra(EXTRA_PASS_IDS);
        RemoteViews rv = ClarityAutofillService.presentation(getPackageName(), e.optString("name"), e.optString("username"));
        Dataset.Builder ds = new Dataset.Builder(rv);
        boolean any = false;
        if (users != null) for (AutofillId id : users) { ds.setValue(id, AutofillValue.forText(e.optString("username"))); any = true; }
        if (passes != null) for (AutofillId id : passes) { ds.setValue(id, AutofillValue.forText(e.optString("password"))); any = true; }
        if (!any) { setResult(RESULT_CANCELED); finish(); return; }
        Intent reply = new Intent().putExtra(AutofillManager.EXTRA_AUTHENTICATION_RESULT, ds.build());
        setResult(RESULT_OK, reply);
        finish();
    }
}
