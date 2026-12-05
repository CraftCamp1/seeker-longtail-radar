import fs from 'node:fs'
import path from 'node:path'

const gradlePath = path.resolve(process.cwd(), 'android', 'app', 'build.gradle')
if (!fs.existsSync(gradlePath)) {
  throw new Error(`Missing ${gradlePath}. Run expo prebuild --platform android first.`)
}

let content = fs.readFileSync(gradlePath, 'utf8')

if (!content.includes('longtail-release.keystore')) {
  const releaseBlock = `
        release {
            storeFile file('longtail-release.keystore')
            storePassword System.getenv('KEYSTORE_PASS') ?: 'longtail2026'
            keyAlias System.getenv('KEY_ALIAS') ?: 'longtail-radar'
            keyPassword System.getenv('KEY_PASS') ?: 'longtail2026'
        }`

  content = content.replace(/signingConfigs\s*\{/, `signingConfigs {${releaseBlock}`)
  content = content.replace(
    /(release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
    '$1signingConfig signingConfigs.release',
  )
  fs.writeFileSync(gradlePath, content, 'utf8')
  console.log('Configured release signing in android/app/build.gradle')
} else {
  console.log('Release signing already configured in android/app/build.gradle')
}
