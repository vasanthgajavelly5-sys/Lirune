require 'xcodeproj'
require 'fileutils'

ios_dir = Dir.pwd
xcodeproj_path = Dir.glob('*.xcodeproj').first or raise 'No .xcodeproj found'
project = Xcodeproj::Project.open(xcodeproj_path)

app_target = project.targets.find { |t| t.product_type == 'com.apple.product-type.application' }
raise 'No iOS application target found' unless app_target

app_name = app_target.name
ui_test_name = "#{app_name}UITests"
ui_target = project.targets.find { |t| t.name == ui_test_name }
unless ui_target
  ui_target = project.new_target(:ui_test_bundle, ui_test_name, :ios, '16.4')
  ui_target.add_dependency(app_target)
end
ui_target.product_name = ui_test_name
if ui_target.product_reference
  ui_target.product_reference.name = "#{ui_test_name}.xctest"
  ui_target.product_reference.path = "#{ui_test_name}.xctest"
end

test_dir = File.join(ios_dir, ui_test_name)
FileUtils.mkdir_p(test_dir)
swift_src = File.expand_path('../plugins/native/lirune-ios-tests/LiruneUITests.swift', ios_dir)
raise "Missing XCUITest file at #{swift_src}" unless File.exist?(swift_src)
swift_dst = File.join(test_dir, 'LiruneUITests.swift')
FileUtils.cp(swift_src, swift_dst)

group = project.main_group.find_subpath(ui_test_name, true)
group.set_source_tree('<group>')
file_ref = group.files.find { |f| File.basename(f.path.to_s) == 'LiruneUITests.swift' } || group.new_file(swift_dst)
unless ui_target.source_build_phase.files_references.include?(file_ref)
  ui_target.source_build_phase.add_file_reference(file_ref)
end

ui_target.build_configurations.each do |cfg|
  cfg.build_settings['PRODUCT_NAME'] = ui_test_name
  cfg.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.lirune.reader.uitests'
  cfg.build_settings['TEST_TARGET_NAME'] = app_name
  cfg.build_settings['USES_XCTRUNNER'] = 'YES'
  cfg.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  cfg.build_settings['SWIFT_VERSION'] = '5.0'
  cfg.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '16.4'
  cfg.build_settings['ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES'] = 'YES'
  cfg.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'
  cfg.build_settings['CODE_SIGN_IDENTITY'] = ''
  cfg.build_settings['TARGETED_DEVICE_FAMILY'] = '1,2'
end

project.save

scheme_path = File.join(xcodeproj_path, 'xcshareddata', 'xcschemes', "#{app_name}.xcscheme")
if File.exist?(scheme_path)
  scheme = Xcodeproj::XCScheme.new(scheme_path)
  already_added = scheme.test_action.testables.any? do |t|
    t.buildable_references.any? { |r| r.target_name == ui_test_name }
  end
  unless already_added
    scheme.add_test_target(ui_target)
    scheme.save!
  end
end

puts "Configured XCUITest target #{ui_test_name} targeting #{app_name}"
