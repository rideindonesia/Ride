package id.ride.superapp;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

public class LocationCommandActivity extends Activity {
    private static final int REQUEST_PERMISSIONS = 7302;
    private String pendingToken;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        handleCommand(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCommand(intent);
    }

    private void handleCommand(Intent intent) {
        Uri uri = intent == null ? null : intent.getData();
        String command = uri == null || uri.getLastPathSegment() == null
            ? ""
            : uri.getLastPathSegment();

        if ("stop".equals(command)) {
            stopService(new Intent(this, MitraLocationForegroundService.class));
            finish();
            return;
        }

        if (!"start".equals(command)) {
            finish();
            return;
        }

        pendingToken = uri.getQueryParameter("token");
        if (pendingToken == null || pendingToken.trim().isEmpty()) {
            Toast.makeText(this, "Sesi pelacakan RIDE tidak valid. Buka ulang RIDE.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        if (!hasLocationPermission() || !hasNotificationPermission()) {
            requestRequiredPermissions();
            return;
        }

        startLocationService();
    }

    private boolean hasLocationPermission() {
        boolean fine = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    private boolean hasNotificationPermission() {
        return Build.VERSION.SDK_INT < 33 ||
            checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
    }

    private void requestRequiredPermissions() {
        List<String> required = new ArrayList<>();
        if (!hasLocationPermission()) {
            required.add(android.Manifest.permission.ACCESS_FINE_LOCATION);
            required.add(android.Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (Build.VERSION.SDK_INT >= 33 && !hasNotificationPermission()) {
            required.add(android.Manifest.permission.POST_NOTIFICATIONS);
        }
        requestPermissions(required.toArray(new String[0]), REQUEST_PERMISSIONS);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_PERMISSIONS) return;

        if (!hasLocationPermission()) {
            Toast.makeText(this, "Izin Lokasi Akurat diperlukan agar RIDE dapat mencocokkan pesanan.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        if (!hasNotificationPermission()) {
            Toast.makeText(this, "Izinkan notifikasi agar layanan pelacakan lokasi selalu terlihat.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        startLocationService();
    }

    private void startLocationService() {
        LocationManager locationManager = (LocationManager) getSystemService(LOCATION_SERVICE);
        boolean locationEnabled = false;
        if (locationManager != null) {
            try {
                locationEnabled = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                    || locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
            } catch (Exception ignored) { }
        }
        if (!locationEnabled) {
            Toast.makeText(this, "Aktifkan GPS/Lokasi perangkat untuk menerima pesanan RIDE.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        Intent serviceIntent = new Intent(this, MitraLocationForegroundService.class);
        serviceIntent.setAction(MitraLocationForegroundService.ACTION_START);
        serviceIntent.putExtra(MitraLocationForegroundService.EXTRA_TOKEN, pendingToken);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
        } catch (SecurityException exception) {
            Toast.makeText(this, "Android belum mengizinkan layanan lokasi RIDE. Periksa izin lokasi dan notifikasi.", Toast.LENGTH_LONG).show();
        }
        finish();
    }
}
