package com.perufibra.tecnico;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.content.pm.PackageManager;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "LocationSecurity")
public class LocationSecurityPlugin extends Plugin {
    private static final long LOCATION_TIMEOUT_MS = 8000;
    private static final long MAX_RECENT_LOCATION_AGE_NS = 15_000_000_000L;

    @PluginMethod
    public void getQuickSecurityState(PluginCall call) {
        LocationManager locationManager =
            (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (locationManager == null) {
            resolveUnavailable(call, false, false);
            return;
        }

        boolean hasPermission = hasLocationPermission();
        if (!hasPermission) {
            resolveUnavailable(call, isLocationEnabled(locationManager), false);
            return;
        }

        boolean locationEnabled = isLocationEnabled(locationManager);
        if (!locationEnabled) {
            resolveUnavailable(call, false, true);
            return;
        }

        try {
            String[] providers = new String[] {
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER,
                LocationManager.PASSIVE_PROVIDER
            };
            Location newestRecent = null;

            for (String provider : providers) {
                Location candidate = locationManager.getLastKnownLocation(provider);
                if (candidate == null || !isRecentLocation(candidate)) continue;
                if (isLocationMock(candidate)) {
                    resolveLocation(call, candidate);
                    return;
                }
                if (
                    newestRecent == null
                        || candidate.getElapsedRealtimeNanos() > newestRecent.getElapsedRealtimeNanos()
                ) {
                    newestRecent = candidate;
                }
            }

            if (newestRecent != null) {
                resolveLocation(call, newestRecent);
            } else {
                resolveUnavailable(call, true, true);
            }
        } catch (SecurityException error) {
            resolveUnavailable(call, true, false);
        }
    }

    @PluginMethod
    public void getCurrentLocation(PluginCall call) {
        LocationManager locationManager =
            (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (locationManager == null) {
            resolveUnavailable(call, false, false);
            return;
        }

        boolean hasPermission = hasLocationPermission();

        if (!hasPermission) {
            resolveUnavailable(call, isLocationEnabled(locationManager), false);
            return;
        }

        boolean locationEnabled = isLocationEnabled(locationManager);
        if (!locationEnabled) {
            resolveUnavailable(call, false, true);
            return;
        }

        String provider = getEnabledProvider(locationManager);
        if (provider == null) {
            resolveUnavailable(call, true, true);
            return;
        }

        AtomicBoolean completed = new AtomicBoolean(false);
        Handler handler = new Handler(Looper.getMainLooper());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            CancellationSignal cancellationSignal = new CancellationSignal();
            Runnable timeout = () -> {
                if (completed.compareAndSet(false, true)) {
                    cancellationSignal.cancel();
                    resolveUnavailable(call, true, true);
                }
            };
            handler.postDelayed(timeout, LOCATION_TIMEOUT_MS);

            try {
                locationManager.getCurrentLocation(
                    provider,
                    cancellationSignal,
                    ContextCompat.getMainExecutor(getContext()),
                    location -> {
                        if (!completed.compareAndSet(false, true)) return;
                        handler.removeCallbacks(timeout);
                        if (location == null) {
                            resolveUnavailable(call, true, true);
                        } else {
                            resolveLocation(call, location);
                        }
                    }
                );
            } catch (SecurityException error) {
                handler.removeCallbacks(timeout);
                if (completed.compareAndSet(false, true)) {
                    resolveUnavailable(call, true, false);
                }
            }
            return;
        }

        final LocationListener[] listenerRef = new LocationListener[1];
        Runnable timeout = () -> {
            if (completed.compareAndSet(false, true)) {
                if (listenerRef[0] != null) locationManager.removeUpdates(listenerRef[0]);
                resolveUnavailable(call, true, true);
            }
        };
        listenerRef[0] = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (!completed.compareAndSet(false, true)) return;
                handler.removeCallbacks(timeout);
                locationManager.removeUpdates(this);
                resolveLocation(call, location);
            }

            @Override
            public void onProviderDisabled(String providerName) {
                if (!isLocationEnabled(locationManager)) timeout.run();
            }

            @Override
            public void onProviderEnabled(String providerName) {}

            @Override
            public void onStatusChanged(String providerName, int status, android.os.Bundle extras) {}
        };

        handler.postDelayed(timeout, LOCATION_TIMEOUT_MS);
        try {
            locationManager.requestSingleUpdate(provider, listenerRef[0], Looper.getMainLooper());
        } catch (SecurityException error) {
            handler.removeCallbacks(timeout);
            if (completed.compareAndSet(false, true)) {
                resolveUnavailable(call, true, false);
            }
        }
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        boolean appSettings = Boolean.TRUE.equals(call.getBoolean("appSettings"));
        Intent intent;
        if (appSettings) {
            intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", getContext().getPackageName(), null)
            );
        } else {
            intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    private boolean hasLocationPermission() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED
            || ContextCompat.checkSelfPermission(
                getContext(),
                Manifest.permission.ACCESS_COARSE_LOCATION
            ) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isLocationMock(Location location) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            ? location.isMock()
            : location.isFromMockProvider();
    }

    private boolean isRecentLocation(Location location) {
        long locElapsedNs = location.getElapsedRealtimeNanos();
        long nowElapsedNs = SystemClock.elapsedRealtimeNanos();
        if (locElapsedNs <= 0 || nowElapsedNs < locElapsedNs) {
            return false;
        }
        return (nowElapsedNs - locElapsedNs) <= MAX_RECENT_LOCATION_AGE_NS;
    }

    private boolean isLocationEnabled(LocationManager locationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return locationManager.isLocationEnabled();
        }
        return locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
            || locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
    }

    private String getEnabledProvider(LocationManager locationManager) {
        if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            return LocationManager.GPS_PROVIDER;
        }
        if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            return LocationManager.NETWORK_PROVIDER;
        }
        return null;
    }

    private void resolveLocation(PluginCall call, Location location) {
        JSObject result = new JSObject();
        result.put("locationEnabled", true);
        result.put("permissionGranted", true);
        result.put("isMock", isLocationMock(location));
        result.put("latitude", location.getLatitude());
        result.put("longitude", location.getLongitude());
        if (location.hasAccuracy()) result.put("accuracy", location.getAccuracy());
        if (location.hasSpeed()) result.put("speed", location.getSpeed());
        result.put("timestamp", location.getTime());
        result.put("positionAvailable", true);
        call.resolve(result);
    }

    private void resolveUnavailable(
        PluginCall call,
        boolean locationEnabled,
        boolean permissionGranted
    ) {
        JSObject result = new JSObject();
        result.put("locationEnabled", locationEnabled);
        result.put("permissionGranted", permissionGranted);
        result.put("positionAvailable", false);
        call.resolve(result);
    }
}
