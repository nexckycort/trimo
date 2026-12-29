require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'TrimoEngine'
  s.version        = package['version']
  s.summary        = 'Native preview and thumbnail engine for trimo'
  s.description    = 'AVFoundation-backed timeline preview and thumbnail generation for trimo'
  s.license        = 'MIT'
  s.author         = 'trimo'
  s.homepage       = 'https://github.com/trimo'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.resources = 'TrimoStillClock.mp4'
  s.source_files = '**/*.{h,m,mm,swift}'
  s.exclude_files = 'Tests/**'
end
