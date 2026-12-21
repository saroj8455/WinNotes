package com.winnotes.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WinNotesNativePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
