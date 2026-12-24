package com.gigglego.core.notifications

object DeepLinkRouter {
    fun resolveKidsDestination(deepLink: String?): String = when {
        deepLink.isNullOrBlank() -> "home"
        deepLink.contains("/shop") -> "shop"
        deepLink.contains("/rewards") -> "rewards"
        deepLink.contains("/missions") -> "missions"
        deepLink.contains("/notifications") -> "notifications"
        else -> "home"
    }

    fun resolveParentDestination(deepLink: String?): String = when {
        deepLink.isNullOrBlank() -> "overview"
        deepLink.contains("/approvals") -> "approvals"
        deepLink.contains("/wallet") -> "wallet"
        deepLink.contains("/screentime") -> "screentime"
        deepLink.contains("/subscription") -> "subscription"
        deepLink.contains("/children") -> "children"
        deepLink.contains("/notifications") -> "notifications"
        else -> "overview"
    }
}
