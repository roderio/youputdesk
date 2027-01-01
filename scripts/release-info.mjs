/**
 * electron-builder's beforePack step: writes the Electron version into the release feed (latest*.yml), so the app can
 * tell whether an update brings a new one and pick the faster way to download it (src/main/updater.ts).
 */
export default async function releaseInfo({ packager }) {
  const { config } = packager
  config.releaseInfo = { ...config.releaseInfo, vendor: { ...config.releaseInfo?.vendor, electron: packager.info.framework.version } }
}
