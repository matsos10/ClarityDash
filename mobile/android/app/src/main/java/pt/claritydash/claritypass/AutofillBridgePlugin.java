package pt.claritydash.claritypass;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import android.view.autofill.AutofillManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Ponte JS ↔ serviço de preenchimento automático do Android. */
@CapacitorPlugin(name = "AutofillBridge")
public class AutofillBridgePlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        AutofillManager afm = getContext().getSystemService(AutofillManager.class);
        JSObject r = new JSObject();
        r.put("supported", afm != null && afm.isAutofillSupported());
        r.put("enabled", afm != null && afm.hasEnabledAutofillServices());
        call.resolve(r);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_REQUEST_SET_AUTOFILL_SERVICE);
            i.setData(Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(i);
        } catch (Exception e) {
            getActivity().startActivity(new Intent(Settings.ACTION_SETTINGS));
        }
        call.resolve();
    }

    @PluginMethod
    public void setEntries(PluginCall call) {
        try {
            SecureStore.write(getContext(), ClarityAutofillService.ENTRIES, call.getString("entries", "[]"));
            call.resolve();
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        SecureStore.delete(getContext(), ClarityAutofillService.ENTRIES);
        call.resolve();
    }

    /** Logins guardados a partir de outras apps, à espera de entrar no cofre. */
    @PluginMethod
    public void takePending(PluginCall call) {
        String s = SecureStore.read(getContext(), ClarityAutofillService.PENDING);
        SecureStore.delete(getContext(), ClarityAutofillService.PENDING);
        JSObject r = new JSObject();
        r.put("items", s == null ? "[]" : s);
        call.resolve(r);
    }
}
