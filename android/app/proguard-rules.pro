# Capacitor & WebView keep rules for safe R8 minification & obfuscation
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keepattributes *Annotation*,JavascriptInterface,Signature
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn org.apache.cordova.**
-keep class com.ludoo.game.MainActivity { *; }
-keep class com.ludoo.game.MainActivity$* { *; }
