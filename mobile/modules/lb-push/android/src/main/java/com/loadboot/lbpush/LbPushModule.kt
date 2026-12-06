package com.loadboot.lbpush

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Only here so the JS side can tell a build that draws chat-style pushes from an older one
// (mobile/src/lib/push.ts saves such a phone with p256dh 'fcm2'; push-worker then sends it data-only).
class LbPushModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LbPush")
    Function("version") { 1 }
  }
}
