# WebView talks to the app through WebMessageListener, so no @JavascriptInterface rules are needed.

# PDFBox decodes JPEG 2000 pictures with an optional library that isn't shipped; merging copies them undecoded.
-dontwarn com.gemalto.jp2.**
