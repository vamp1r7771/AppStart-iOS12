Pod::Spec.new do |s|
  s.name = 'AppStartCompatibilityModules'
  s.version = '0.1.0'
  s.summary = 'iOS 12-compatible React Native bridge modules for AppStart port'
  s.homepage = 'https://github.com/vamp1r7771/AppStart-iOS12'
  s.license = { :type => 'MIT' }
  s.author = { 'AppStart iOS 12 port' => 'noreply@example.invalid' }
  s.platform = :ios, '12.0'
  s.frameworks = 'AdSupport', 'Security', 'CoreImage'
  s.source = { :git => 'https://github.com/vamp1r7771/AppStart-iOS12.git', :tag => s.version.to_s }
  s.source_files = '*.m'
  s.dependency 'React-Core'
end
