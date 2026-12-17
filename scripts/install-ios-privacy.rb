#!/usr/bin/env ruby
# Add the first-party privacy manifest to the generated App target only.
# Never edit SDK manifests or invent a required-reason declaration.
require 'fileutils'
require 'xcodeproj'
source = 'native/ios/PrivacyInfo.xcprivacy'
dest = 'ios/App/App/PrivacyInfo.xcprivacy'
abort 'Missing WorkSet privacy manifest' unless File.file?(source)
FileUtils.cp(source, dest)
project = Xcodeproj::Project.open('ios/App/App.xcodeproj')
target = project.targets.find { |t| t.name == 'App' && t.product_type == 'com.apple.product-type.application' }
abort 'WorkSet app target missing' unless target
group = project.main_group.find_subpath('App', false)
abort 'Generated App group missing' unless group
ref = group.files.find { |f| f.path == 'PrivacyInfo.xcprivacy' } || group.new_file('PrivacyInfo.xcprivacy')
phase = target.resources_build_phase
phase.add_file_reference(ref, true) unless phase.files_references.include?(ref)
project.save
puts 'Installed WorkSet privacy manifest in the app resources.'
