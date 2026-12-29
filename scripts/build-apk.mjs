import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = path.resolve(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const DIST_DIR = path.join(FRONTEND_DIR, 'dist');
const ANDROID_DIR = path.join(FRONTEND_DIR, 'android');
const ANDROID_PUBLIC_DIR = path.join(ANDROID_DIR, 'app', 'src', 'main', 'assets', 'public');
const APP_BUILD_GRADLE = path.join(ANDROID_DIR, 'app', 'build.gradle');
const LOCAL_PROPERTIES = path.join(ANDROID_DIR, 'local.properties');
const OUTPUT_DIR = path.join(ROOT_DIR, 'dist', 'apk');

const PRESERVED_CORDOVA_FILES = new Set(['cordova.js', 'cordova_plugins.js']);
const isWindows = process.platform === 'win32';

function parseArgs(argv) {
  const options = {
    release: false,
    install: false,
    skipWeb: false,
    webOnly: false,
    apiUrl: '',
  };

  for (const arg of argv) {
    if (arg === '--release') options.release = true;
    else if (arg === '--install') options.install = true;
    else if (arg === '--skip-web') options.skipWeb = true;
    else if (arg === '--web-only') options.webOnly = true;
    else if (arg.startsWith('--api=')) options.apiUrl = arg.slice('--api='.length).trim();
  }

  return options;
}

function resolveJavaHome() {
  const javaBin = isWindows ? 'java.exe' : 'java';
  const candidates = [];

  if (process.env.JAVA_HOME) {
    candidates.push(process.env.JAVA_HOME);
  }

  if (isWindows) {
    candidates.push('C:\\Program Files\\Android\\Android Studio\\jbr');
    const adoptiumRoot = 'C:\\Program Files\\Eclipse Adoptium';
    if (fs.existsSync(adoptiumRoot)) {
      const entries = fs
        .readdirSync(adoptiumRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory() && d.name.startsWith('jdk-'))
        .map((d) => path.join(adoptiumRoot, d.name))
        .sort()
        .reverse();
      candidates.push(...entries);
    }
  }

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(path.join(candidate, 'bin', javaBin))) {
      return candidate;
    }
  }

  return '';
}

function resolveAndroidSdk() {
  if (fs.existsSync(LOCAL_PROPERTIES)) {
    const content = fs.readFileSync(LOCAL_PROPERTIES, 'utf8');
    const match = content.match(/^sdk\.dir=(.+)$/m);
    if (match) {
      const unescaped = match[1].trim().replace(/\\:/g, ':').replace(/\\\\/g, '\\');
      if (fs.existsSync(unescaped)) {
        return unescaped;
      }
    }
  }

  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    isWindows && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk')
      : '',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const escaped = candidate.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
      fs.writeFileSync(LOCAL_PROPERTIES, `sdk.dir=${escaped}\n`, 'utf8');
      console.log(`[apk-build] Generated android/local.properties -> ${candidate}`);
      return candidate;
    }
  }

  return '';
}

function readAppVersion() {
  if (!fs.existsSync(APP_BUILD_GRADLE)) return '1.0';
  const content = fs.readFileSync(APP_BUILD_GRADLE, 'utf8');
  const match = content.match(/versionName\s+["']([^"']+)["']/);
  return match ? match[1] : '1.0';
}

function readConfiguredApiUrl(overrideUrl) {
  if (overrideUrl) return overrideUrl;
  const prodEnvPath = path.join(FRONTEND_DIR, '.env.production');
  if (fs.existsSync(prodEnvPath)) {
    const content = fs.readFileSync(prodEnvPath, 'utf8');
    const match = content.match(/^VITE_API_URL=(.+)$/m);
    if (match) return match[1].trim();
  }
  return '(default fallback in apiClient.ts)';
}

function runCommand(label, command, args, cwd, extraEnv = {}) {
  console.log(`\n==> ${label}`);
  const result = isWindows
    ? spawnSync([command, ...args].join(' '), {
        cwd,
        env: { ...process.env, ...extraEnv },
        stdio: 'inherit',
        shell: true,
      })
    : spawnSync(command, args, {
        cwd,
        env: { ...process.env, ...extraEnv },
        stdio: 'inherit',
        shell: false,
      });

  if (result.error) {
    throw new Error(`${label} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${label} exited with code ${result.status}`);
  }
}

/**
 * Syncs frontend/dist into android/app/src/main/assets/public in-place without calling
 * rmdir on OneDrive-watched directories (avoiding Windows EPERM directory-lock errors).
 */
function syncWebAssetsInPlace(srcDir, destDir, isRoot = true) {
  fs.mkdirSync(destDir, { recursive: true });

  const srcEntries = new Map(
    fs.readdirSync(srcDir, { withFileTypes: true }).map((entry) => [entry.name, entry])
  );

  for (const destEntry of fs.readdirSync(destDir, { withFileTypes: true })) {
    if (isRoot && PRESERVED_CORDOVA_FILES.has(destEntry.name)) {
      continue;
    }
    const destPath = path.join(destDir, destEntry.name);
    const matchingSrc = srcEntries.get(destEntry.name);

    if (destEntry.isDirectory()) {
      if (matchingSrc && matchingSrc.isDirectory()) {
        continue;
      }
      // Remove stale files inside directory without failing if OneDrive locks the folder itself
      for (const child of fs.readdirSync(destPath, { withFileTypes: true })) {
        const childPath = path.join(destPath, child.name);
        if (child.isFile()) {
          fs.unlinkSync(childPath);
        }
      }
    } else if (!matchingSrc || !matchingSrc.isFile()) {
      fs.unlinkSync(destPath);
    }
  }

  let copiedFiles = 0;
  for (const [name, srcEntry] of srcEntries) {
    const srcPath = path.join(srcDir, name);
    const destPath = path.join(destDir, name);
    if (srcEntry.isDirectory()) {
      copiedFiles += syncWebAssetsInPlace(srcPath, destPath, false);
    } else if (srcEntry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      copiedFiles += 1;
    }
  }

  return copiedFiles;
}

function verifySyncedAssets() {
  const distIndex = path.join(DIST_DIR, 'index.html');
  const androidIndex = path.join(ANDROID_PUBLIC_DIR, 'index.html');
  if (!fs.existsSync(distIndex) || !fs.existsSync(androidIndex)) {
    throw new Error('Asset verification failed: index.html missing after sync.');
  }
  const srcHtml = fs.readFileSync(distIndex, 'utf8');
  const destHtml = fs.readFileSync(androidIndex, 'utf8');
  if (srcHtml !== destHtml) {
    throw new Error('Asset verification failed: Android index.html does not match dist/index.html.');
  }
}

function findGeneratedApk(variant) {
  const variantDir = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', variant);
  if (!fs.existsSync(variantDir)) {
    throw new Error(`APK output directory not found: ${variantDir}`);
  }

  const apkFiles = fs
    .readdirSync(variantDir)
    .filter((name) => name.endsWith('.apk'))
    .map((name) => {
      const fullPath = path.join(variantDir, name);
      return { name, fullPath, mtimeMs: fs.statSync(fullPath).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (apkFiles.length === 0) {
    throw new Error(`No .apk file found inside ${variantDir}`);
  }

  return apkFiles[0];
}

function main() {
  const startedAt = Date.now();
  const options = parseArgs(process.argv.slice(2));
  const variant = options.release ? 'release' : 'debug';
  const gradleTask = options.release ? ':app:assembleRelease' : ':app:assembleDebug';

  const javaHome = resolveJavaHome();
  if (!javaHome) {
    console.error('[apk-build] ERROR: JDK not found. Install JDK 17/21 or Android Studio.');
    process.exit(1);
  }

  const androidSdk = resolveAndroidSdk();
  if (!androidSdk) {
    console.error(
      '[apk-build] ERROR: Android SDK not found. Set ANDROID_HOME or configure frontend/android/local.properties.'
    );
    process.exit(1);
  }

  const buildEnv = {
    JAVA_HOME: javaHome,
    ANDROID_HOME: androidSdk,
    PATH: `${path.join(javaHome, 'bin')}${path.delimiter}${process.env.PATH || ''}`,
  };
  if (options.apiUrl) {
    buildEnv.VITE_API_URL = options.apiUrl;
  }

  const versionName = readAppVersion();
  const targetApi = readConfiguredApiUrl(options.apiUrl);

  console.log('====================================================');
  console.log(` PeruFibra APK Builder (v${versionName} - ${variant})`);
  console.log(` JAVA_HOME   : ${javaHome}`);
  console.log(` ANDROID_SDK : ${androidSdk}`);
  console.log(` VITE_API_URL: ${targetApi}`);
  console.log('====================================================');

  if (!options.skipWeb) {
    runCommand('1/3 Building React/Vite web bundle', 'npm', ['run', 'build'], FRONTEND_DIR, buildEnv);

    console.log('\n==> 2/3 Syncing web assets (OneDrive-safe) & updating Capacitor plugins');
    const copiedCount = syncWebAssetsInPlace(DIST_DIR, ANDROID_PUBLIC_DIR);
    verifySyncedAssets();
    console.log(`[apk-build] Synced ${copiedCount} web asset files into android/app/src/main/assets/public`);

    runCommand(
      'Updating Capacitor Android plugins',
      'npx',
      ['cap', 'update', 'android'],
      FRONTEND_DIR,
      buildEnv
    );
  } else {
    console.log('\n==> Skipping web build and Capacitor sync (--skip-web)');
  }

  if (options.webOnly) {
    console.log('\n[apk-build] Web build and Android sync completed (--web-only).');
    return;
  }

  // Incremental Gradle build without :clean and with --no-watch-fs prevents OneDrive file-lock failures
  const gradleCmd = isWindows ? '.\\gradlew.bat' : './gradlew';
  runCommand(
    `3/3 Compiling Android APK (${gradleTask})`,
    gradleCmd,
    [gradleTask, '--no-watch-fs'],
    ANDROID_DIR,
    buildEnv
  );

  const generatedApk = findGeneratedApk(variant);
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const isUnsigned = generatedApk.name.includes('unsigned');
  const suffix = isUnsigned ? `${variant}-unsigned` : variant;
  const versionedName = `perufibra-tecnico-v${versionName}-${suffix}.apk`;
  const latestName = 'perufibra-tecnico-latest.apk';

  const versionedDest = path.join(OUTPUT_DIR, versionedName);
  const latestDest = path.join(OUTPUT_DIR, latestName);

  fs.copyFileSync(generatedApk.fullPath, versionedDest);
  fs.copyFileSync(generatedApk.fullPath, latestDest);

  const sizeMb = (fs.statSync(versionedDest).size / (1024 * 1024)).toFixed(2);
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log('\n====================================================');
  console.log(` APK BUILD COMPLETED IN ${elapsedSec}s`);
  console.log(` Size   : ${sizeMb} MB`);
  console.log(` Output : ${versionedDest}`);
  console.log(` Latest : ${latestDest}`);
  if (isUnsigned) {
    console.log(' WARNING: Release APK is UNSIGNED (configure signingConfigs in app/build.gradle).');
  }
  console.log('====================================================');

  if (options.install) {
    const adbBin = path.join(androidSdk, 'platform-tools', isWindows ? 'adb.exe' : 'adb');
    if (!fs.existsSync(adbBin)) {
      throw new Error(`adb binary not found at ${adbBin}`);
    }
    console.log('\n==> Installing APK onto connected Android device via adb...');
    const installRes = spawnSync(adbBin, ['install', '-r', versionedDest], {
      stdio: 'inherit',
      shell: false,
    });
    if (installRes.status !== 0) {
      throw new Error(`adb install exited with code ${installRes.status}`);
    }
  }
}

try {
  main();
} catch (error) {
  console.error(`\n[apk-build] FAILED: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
