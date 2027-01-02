package id.ride.superapp;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class MitraLocationForegroundService extends Service {
    public static final String ACTION_START = "id.ride.superapp.action.START_MITRA_LOCATION";
    public static final String ACTION_STOP = "id.ride.superapp.action.STOP_MITRA_LOCATION";
    public static final String EXTRA_TOKEN = "location_tracking_token";

    private static final String CHANNEL_ID = "ride_mitra_location";
    private static final int NOTIFICATION_ID = 7301;
    private static final String PREFS = "ride_mitra_location";
    private static final String TOKEN_KEY = "tracking_token";
    private static final String API_URL = "https://workspaceapi-server-production-641f.up.railway.app/api/mitra/location/native";
    private static final long UPDATE_INTERVAL_MS = 30_000L;

    private LocationManager locationManager;
    private LocationListener locationListener;
    private ExecutorService networkExecutor;
    private final AtomicBoolean requestInFlight = new AtomicBoolean(false);
    private long lastSentElapsedMs = 0L;

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        networkExecutor = Executors.newSingleThreadExecutor();
        createNotificationChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            clearSavedToken();
            stopTracking();
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            String suppliedToken = intent.getStringExtra(EXTRA_TOKEN);
            if (suppliedToken != null && !suppliedToken.trim().isEmpty()) {
                getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(TOKEN_KEY, suppliedToken).apply();
            }
        }

        String token = getSharedPreferences(PREFS, MODE_PRIVATE).getString(TOKEN_KEY, null);
        if (token == null || token.isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }

        try {
            Notification notification = buildNotification();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (SecurityException exception) {
            clearSavedToken();
            stopSelf();
            return START_NOT_STICKY;
        }

        startTracking();
        return START_STICKY;
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Pelacakan lokasi mitra",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Menjaga lokasi mitra tetap terbaru selama status Online atau order aktif.");
            channel.setShowBadge(false);
            channel.enableVibration(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification() {
        Intent openRide = new Intent(this, LauncherActivity.class);
        openRide.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            7301,
            openRide,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            builder = new Notification.Builder(this);
        }

        return builder
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle("RIDE • Lokasi Mitra Aktif")
            .setContentText("Lokasi diperbarui agar Anda dapat menerima pesanan.")
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(contentIntent)
            .build();
    }

    private boolean hasLocationPermission() {
        boolean fine = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        boolean coarse = checkSelfPermission(android.Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
        return fine || coarse;
    }

    private void startTracking() {
        if (locationManager == null || !hasLocationPermission()) {
            stopSelf();
            return;
        }

        stopTracking();
        locationListener = new LocationListener() {
            @Override
            public void onLocationChanged(Location location) {
                if (location != null) sendLocation(location);
            }

            @Override
            public void onProviderEnabled(String provider) { }

            @Override
            public void onProviderDisabled(String provider) { }
        };

        boolean registered = false;
        try {
            List<String> providers = locationManager.getProviders(true);
            for (String provider : providers) {
                if (!LocationManager.GPS_PROVIDER.equals(provider)
                    && !LocationManager.NETWORK_PROVIDER.equals(provider)) {
                    continue;
                }
                try {
                    locationManager.requestLocationUpdates(
                        provider,
                        UPDATE_INTERVAL_MS,
                        0f,
                        locationListener,
                        Looper.getMainLooper()
                    );
                    registered = true;
                } catch (SecurityException ignored) {
                    // The next available provider may still be usable.
                }
            }
        } catch (SecurityException ignored) {
            registered = false;
        }

        if (!registered) stopSelf();
    }

    private void sendLocation(Location location) {
        long now = SystemClock.elapsedRealtime();
        if (now - lastSentElapsedMs < 15_000L) return;
        if (!requestInFlight.compareAndSet(false, true)) return;
        lastSentElapsedMs = now;

        final double latitude = location.getLatitude();
        final double longitude = location.getLongitude();
        final double speedKmh = location.hasSpeed()
            ? Math.max(0d, location.getSpeed() * 3.6d)
            : 0d;

        networkExecutor.execute(() -> {
            HttpURLConnection connection = null;
            try {
                String token = getSharedPreferences(PREFS, MODE_PRIVATE).getString(TOKEN_KEY, null);
                if (token == null || token.isEmpty()) {
                    stopSelf();
                    return;
                }

                connection = (HttpURLConnection) new URL(API_URL).openConnection();
                connection.setRequestMethod("POST");
                connection.setConnectTimeout(10_000);
                connection.setReadTimeout(10_000);
                connection.setDoOutput(true);
                connection.setRequestProperty("Authorization", "Bearer " + token);
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8");

                JSONObject payload = new JSONObject();
                payload.put("lat", latitude);
                payload.put("lng", longitude);
                payload.put("speedKmh", speedKmh);

                byte[] body = payload.toString().getBytes(StandardCharsets.UTF_8);
                try (OutputStream output = connection.getOutputStream()) {
                    output.write(body);
                    output.flush();
                }

                int status = connection.getResponseCode();
                InputStream stream = status >= 200 && status < 300
                    ? connection.getInputStream()
                    : connection.getErrorStream();

                String responseBody = "";
                if (stream != null) {
                    try (InputStream input = stream; ByteArrayOutputStream output = new ByteArrayOutputStream()) {
                        byte[] buffer = new byte[2048];
                        int count;
                        while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
                        responseBody = output.toString("UTF-8");
                    }
                }

                if (status >= 200 && status < 300) {
                    JSONObject response = new JSONObject(responseBody);
                    String renewedToken = response.optString("token", "");
                    if (!renewedToken.isEmpty()) {
                        getSharedPreferences(PREFS, MODE_PRIVATE)
                            .edit().putString(TOKEN_KEY, renewedToken).apply();
                    }
                } else if (status == 401 || status == 403 || status == 409) {
                    clearSavedToken();
                    stopTracking();
                    stopSelf();
                }
            } catch (Exception ignored) {
                // Transient connectivity errors are retried on the next GPS update.
            } finally {
                if (connection != null) connection.disconnect();
                requestInFlight.set(false);
            }
        });
    }

    private void stopTracking() {
        if (locationManager != null && locationListener != null) {
            try {
                locationManager.removeUpdates(locationListener);
            } catch (SecurityException ignored) { }
        }
        locationListener = null;
    }

    private void clearSavedToken() {
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove(TOKEN_KEY).apply();
    }

    @Override
    public void onDestroy() {
        stopTracking();
        if (networkExecutor != null) networkExecutor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
