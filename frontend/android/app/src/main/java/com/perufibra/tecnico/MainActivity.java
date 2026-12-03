package com.perufibra.tecnico;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocationSecurityPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
