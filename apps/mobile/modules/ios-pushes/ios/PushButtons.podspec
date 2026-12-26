# SPDX-FileCopyrightText: 2026 Desktop Technologies Limited
# SPDX-License-Identifier: AGPL-3.0-or-later

Pod::Spec.new do |s|
  s.name           = 'PushButtons'
  s.version        = '1.0.0'
  s.summary        = 'Answers a push\'s Confirm button with the app closed'
  s.license        = 'AGPL-3.0-or-later'
  s.author         = 'MoniMata'
  s.homepage       = 'https://monimata.ng'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: 'https://github.com/kaosi-anikwe/monimata.git' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'ExpoNotifications'

  s.source_files = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
