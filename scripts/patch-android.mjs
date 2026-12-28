// Патч сгенерированного Capacitor Android-проекта:
// fullscreen + landscape + keep-screen-on + вибрация + иконки.
import fs from 'node:fs';
import path from 'node:path';

const cfg = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const appId = cfg.appId;
const root = 'android/app/src/main';
const log = (...a) => console.log('[patch]', ...a);

// 1) AndroidManifest: ориентация + VIBRATE
const manifestPath = path.join(root, 'AndroidManifest.xml');
let mf = fs.readFileSync(manifestPath, 'utf8');
if (!mf.includes('android:screenOrientation')) {
  mf = mf.replace(/<activity([^>]*)>/, (m, attrs) =>
    `<activity${attrs} android:screenOrientation="sensorLandscape">`);
}
if (!mf.includes('android.permission.VIBRATE')) {
  mf = mf.replace('</manifest>', '    <uses-permission android:name="android.permission.VIBRATE" />\n</manifest>');
}
fs.writeFileSync(manifestPath, mf);
log('manifest: landscape + VIBRATE');

// 2) styles.xml: fullscreen, cutout, чёрные системные бары
const stylesPath = path.join(root, 'res/values/styles.xml');
let st = fs.readFileSync(stylesPath, 'utf8');
const extra = [
  '        <item name="android:windowFullscreen">true</item>',
  '        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>',
  '        <item name="android:statusBarColor">#000000</item>',
  '        <item name="android:navigationBarColor">#000000</item>',
  '        <item name="android:windowBackground">#000000</item>'
].join('\n');
st = st.replace(/(<style name="AppTheme.NoActionBar"[^>]*>)([\s\S]*?)(<\/style>)/,
  (m, a, b, c) => a + b + '\n' + extra + '\n    ' + c);
fs.writeFileSync(stylesPath, st);
log('styles: fullscreen');

// 3) MainActivity: immersive sticky + экран не гаснет
const javaDir = path.join(root, 'java', ...appId.split('.'));
fs.mkdirSync(javaDir, { recursive: true });
fs.writeFileSync(path.join(javaDir, 'MainActivity.java'), `package ${appId};

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUi();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
}
`);
log('MainActivity: immersive + keepScreenOn');

// 4) Иконки
const resSrc = 'resources/android';
const resDst = path.join(root, 'res');
const anydpi = path.join(resDst, 'mipmap-anydpi-v26');
if (fs.existsSync(anydpi)) fs.rmSync(anydpi, { recursive: true });
if (fs.existsSync(resSrc)) {
  for (const dir of fs.readdirSync(resSrc)) {
    const from = path.join(resSrc, dir);
    if (!fs.statSync(from).isDirectory()) continue;
    const to = path.join(resDst, dir);
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from)) {
      fs.copyFileSync(path.join(from, f), path.join(to, f));
    }
  }
  log('иконки установлены');
}
log('готово ✔');
