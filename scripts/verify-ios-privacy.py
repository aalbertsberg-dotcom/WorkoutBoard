#!/usr/bin/env python3
"""Validate actual iOS application bundle privacy resources; inventory SDK declarations."""
import pathlib, plistlib, sys, json
bundle=pathlib.Path(sys.argv[1])
assert bundle.is_dir(), 'App bundle missing'
def read(path):
    with path.open('rb') as handle:
        return plistlib.load(handle)
expected=read(pathlib.Path('native/ios/PrivacyInfo.xcprivacy'))
actual=read(bundle/'PrivacyInfo.xcprivacy')
assert actual==expected, 'Bundled privacy manifest differs from reviewed source'
info=read(bundle/'Info.plist')
assert info['CFBundleIdentifier']=='com.workset.mobile'
for key in ['NSLocationWhenInUseUsageDescription','NSLocationAlwaysAndWhenInUseUsageDescription','NSMotionUsageDescription','NSCameraUsageDescription']:
    assert isinstance(info.get(key),str) and info[key].strip(), f'Missing permission explanation: {key}'
assert 'location' in info.get('UIBackgroundModes',[])
assert 'NSHealthShareUsageDescription' not in info and 'NSHealthUpdateUsageDescription' not in info, 'Unexpected HealthKit usage descriptions: review before release'
assert 'NSUserTrackingUsageDescription' not in info, 'Unexpected tracking permission'
for file in sorted(bundle.rglob('PrivacyInfo.xcprivacy')):
    data=read(file)
    assert isinstance(data,dict), f'Invalid manifest: {file}'
    print(json.dumps({'manifest':str(file.relative_to(bundle)),'tracking':data.get('NSPrivacyTracking',False),'requiredReasons':data.get('NSPrivacyAccessedAPITypes',[]),'collectedTypes':[entry.get('NSPrivacyCollectedDataType') for entry in data.get('NSPrivacyCollectedDataTypes',[])]},sort_keys=True))
    assert not data.get('NSPrivacyTracking',False), f'Unexpected SDK tracking declaration: {file}'
    assert not data.get('NSPrivacyTrackingDomains',[]), f'Unexpected SDK tracking domains: {file}'
print('WorkSet app manifest and permission descriptions verified. SDK inventory requires review; not an App Store approval.')
