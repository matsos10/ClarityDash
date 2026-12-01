package pt.claritydash.claritypass;

import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AutofillBridgePlugin.class);
        super.onCreate(savedInstanceState);
        // impede capturas de ecrã e a pré-visualização nas apps recentes
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }
}
