#!/usr/bin/env python3
"""Report candidate required-reason API use from installed, lockfile-pinned native sources.
Review evidence, not a substitute for Apple's archive assessment. No reason is guessed.
"""
import pathlib, re, json, sys
root=pathlib.Path('.')
packages=['@capacitor/ios','@capacitor/app','@capacitor/share','@capacitor-community/background-geolocation']
patterns={
 'UserDefaults': r'\b(?:UserDefaults|NSUserDefaults|CFPreferences\w*)\b',
 'FileTimestamp': r'\b(?:creationDate|modificationDate|contentModificationDate|creationDateKey|contentModificationDateKey|stat|fstat|lstat|fstatat|getattrlist|fgetattrlist|statx|st_mtime|st_ctime|st_birthtime)\b',
 'SystemBootTime': r'\b(?:systemUptime|mach_absolute_time|mach_continuous_time|kern\.boottime)\b',
 'DiskSpace': r'\b(?:volumeAvailableCapacity\w*|volumeTotalCapacity\w*|systemFreeSize|systemSize|NSFileSystemFreeSize|NSFileSystemSize|statfs|statvfs|fstatfs|fstatvfs)\b',
 'ActiveKeyboards': r'\b(?:activeInputModes|UITextInputMode)\b'
}
allowed={'.swift','.m','.mm','.h','.c','.cc','.cpp'}
for pkg in packages:
    base=root/'node_modules'/pkg
    meta=json.loads((base/'package.json').read_text())
    print(f'SDK {pkg} {meta["version"]}')
    for path in sorted(base.rglob('PrivacyInfo.xcprivacy')):
        print('SOURCE MANIFEST',path)
    for path in sorted(base.rglob('*')):
        if path.suffix not in allowed or not path.is_file():
            continue
        if any(x.lower() in ('tests','test','examples','example','node_modules','android') for x in path.relative_to(base).parts):
            continue
        for number,line in enumerate(path.read_text(errors='replace').splitlines(),1):
            for category,pattern in patterns.items():
                match=re.search(pattern,line)
                if match:
                    print(f'REVIEW {category}: {path}:{number}: {line.strip()[:200]}')
print('Static inventory only; review actual native SDK usage and manifests against Apple required-reason API documentation.')
