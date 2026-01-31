const {
  withPlugins,
  createRunOncePlugin,
  withXcodeProject,
  withDangerousMod,
  withAndroidManifest,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const pkg = { name: 'arp-scanner', version: '1.0.0' };

/**
 * Config plugin to add the native ARPScanner module to the Expo project
 */

// iOS: Add source files to Xcode project
function withARPScannerIOS(config) {
  return withXcodeProject(config, async (config) => {
    const xcodeProject = config.modResults;
    const projectRoot = config.modRequest.projectRoot;
    const platformProjectRoot = config.modRequest.platformProjectRoot;
    const projectName = config.modRequest.projectName || 'NetworkTroubleshooter';

    // Source directory for our native files
    const sourceDir = path.join(projectRoot, 'ios', projectName, 'ARPScanner');
    const targetDir = path.join(platformProjectRoot, projectName, 'ARPScanner');

    // Create target directory if it doesn't exist
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    // Copy files if source exists
    if (fs.existsSync(sourceDir)) {
      const files = ['ARPScanner.h', 'ARPScanner.m', 'ARPScannerBridge.m'];
      for (const file of files) {
        const srcPath = path.join(sourceDir, file);
        const dstPath = path.join(targetDir, file);
        if (fs.existsSync(srcPath)) {
          fs.copyFileSync(srcPath, dstPath);
        }
      }
    }

    // Get the main group
    const mainGroup = xcodeProject.getFirstProject().firstProject.mainGroup;

    // Find or create ARPScanner group
    let arpScannerGroupKey = null;
    const groups = xcodeProject.hash.project.objects['PBXGroup'];

    for (const key in groups) {
      if (groups[key] && (groups[key].name === 'ARPScanner' || groups[key].path === 'ARPScanner')) {
        arpScannerGroupKey = key;
        break;
      }
    }

    if (!arpScannerGroupKey) {
      // Create the group
      const groupUuid = xcodeProject.generateUuid();
      arpScannerGroupKey = groupUuid;

      xcodeProject.hash.project.objects['PBXGroup'][groupUuid] = {
        isa: 'PBXGroup',
        children: [],
        name: 'ARPScanner',
        path: 'ARPScanner',
        sourceTree: '"<group>"',
      };
      xcodeProject.hash.project.objects['PBXGroup'][groupUuid + '_comment'] = 'ARPScanner';

      // Add group to main group (find the project name group first)
      for (const key in groups) {
        if (groups[key] && groups[key].name === projectName) {
          if (groups[key].children) {
            groups[key].children.push({ value: groupUuid, comment: 'ARPScanner' });
          }
          break;
        }
      }
    }

    // Define the source files to add
    const sourceFiles = [
      { name: 'ARPScanner.h', type: 'header' },
      { name: 'ARPScanner.m', type: 'source' },
      { name: 'ARPScannerBridge.m', type: 'source' },
    ];

    // Add files to the project
    const target = xcodeProject.getFirstTarget();
    for (const file of sourceFiles) {
      const filePath = `${projectName}/ARPScanner/${file.name}`;

      // Check if file already exists in project
      const buildFiles = xcodeProject.hash.project.objects['PBXBuildFile'] || {};
      const fileAlreadyAdded = Object.values(buildFiles).some(
        (bf) => bf && bf.fileRef_comment && bf.fileRef_comment.includes(file.name)
      );

      if (!fileAlreadyAdded) {
        if (file.type === 'source') {
          xcodeProject.addSourceFile(filePath, { target: target.uuid }, arpScannerGroupKey);
        } else if (file.type === 'header') {
          xcodeProject.addHeaderFile(filePath, { target: target.uuid }, arpScannerGroupKey);
        }
      }
    }

    return config;
  });
}

// Android: Create the native module files and register the package
function withARPScannerAndroid(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const projectRoot = config.modRequest.projectRoot;
      const platformRoot = config.modRequest.platformProjectRoot;

      // Package directory
      const packageName = 'com.networktroubleshooter.arpscanner';
      const packageDir = path.join(
        platformRoot,
        'app/src/main/java/com/networktroubleshooter/arpscanner'
      );

      // Source directory
      const sourceDir = path.join(
        projectRoot,
        'android/app/src/main/java/com/networktroubleshooter/arpscanner'
      );

      // Create target directory
      if (!fs.existsSync(packageDir)) {
        fs.mkdirSync(packageDir, { recursive: true });
      }

      // Copy Java files if they exist in source
      if (fs.existsSync(sourceDir)) {
        const files = ['ARPScannerModule.java', 'ARPScannerPackage.java'];
        for (const file of files) {
          const srcPath = path.join(sourceDir, file);
          const dstPath = path.join(packageDir, file);
          if (fs.existsSync(srcPath)) {
            fs.copyFileSync(srcPath, dstPath);
          }
        }
      }

      // Update MainApplication.kt to register the package
      const mainAppPath = path.join(
        platformRoot,
        'app/src/main/java/com/yourcompany/networktroubleshooter/MainApplication.kt'
      );

      if (fs.existsSync(mainAppPath)) {
        let content = fs.readFileSync(mainAppPath, 'utf8');

        // Add import if not present
        const importStatement = 'import com.networktroubleshooter.arpscanner.ARPScannerPackage';
        if (!content.includes(importStatement)) {
          // Add after the last import
          const lastImportMatch = content.match(/^import .+$/gm);
          if (lastImportMatch) {
            const lastImport = lastImportMatch[lastImportMatch.length - 1];
            content = content.replace(lastImport, `${lastImport}\n${importStatement}`);
          }
        }

        // Add package to getPackages() if not present
        const packageAdd = 'add(ARPScannerPackage())';
        if (!content.includes(packageAdd) && !content.includes('ARPScannerPackage')) {
          // Find the getPackages function and add our package
          const packagesApplyMatch = content.match(
            /PackageList\(this\)\.packages\.apply\s*\{([^}]*)\}/
          );
          if (packagesApplyMatch) {
            const existingApply = packagesApplyMatch[0];
            const newApply = existingApply.replace(
              /\.apply\s*\{([^}]*)\}/,
              `.apply {\n              ${packageAdd}$1}`
            );
            content = content.replace(existingApply, newApply);
          }
        }

        fs.writeFileSync(mainAppPath, content);
      }

      return config;
    },
  ]);
}

// Android: Add network permissions
function withARPScannerPermissions(config) {
  return withAndroidManifest(config, async (config) => {
    const androidManifest = config.modResults;

    // Ensure permissions array exists
    if (!androidManifest.manifest['uses-permission']) {
      androidManifest.manifest['uses-permission'] = [];
    }

    const permissions = androidManifest.manifest['uses-permission'];

    // Add INTERNET permission if not present
    const hasInternet = permissions.some(
      (p) => p.$?.['android:name'] === 'android.permission.INTERNET'
    );
    if (!hasInternet) {
      permissions.push({
        $: { 'android:name': 'android.permission.INTERNET' },
      });
    }

    // Add ACCESS_NETWORK_STATE permission
    const hasNetworkState = permissions.some(
      (p) => p.$?.['android:name'] === 'android.permission.ACCESS_NETWORK_STATE'
    );
    if (!hasNetworkState) {
      permissions.push({
        $: { 'android:name': 'android.permission.ACCESS_NETWORK_STATE' },
      });
    }

    return config;
  });
}

const withARPScanner = (config) => {
  return withPlugins(config, [
    withARPScannerIOS,
    withARPScannerAndroid,
    withARPScannerPermissions,
  ]);
};

module.exports = createRunOncePlugin(withARPScanner, pkg.name, pkg.version);
