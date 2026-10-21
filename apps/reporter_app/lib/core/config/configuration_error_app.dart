import 'package:flutter/material.dart';
import '../constants/app_constants.dart';

/// Screen displayed when the application is started with an invalid backend configuration.
///
/// Presents clear, non-sensitive bilingual diagnostic guidance in Kannada and English without
/// disclosing internal secrets, keys, or endpoints.
class ConfigurationErrorApp extends StatelessWidget {
  final String errorMessage;

  const ConfigurationErrorApp({
    super.key,
    required this.errorMessage,
  });

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'ವಾರ್ತಾ ವರದಿಗಾರ - Configuration Error',
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(AppConstants.primaryColorValue),
          error: const Color(AppConstants.secondaryColorValue),
        ),
      ),
      home: Scaffold(
        backgroundColor: const Color(AppConstants.surfaceColorValue),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24.0),
              child: Card(
                elevation: 2,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: const BorderSide(
                    color: Color(AppConstants.secondaryColorValue),
                    width: 1.5,
                  ),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(24.0),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.error_outline_rounded,
                        color: Color(AppConstants.secondaryColorValue),
                        size: 64,
                      ),
                      const SizedBox(height: 16),
                      const Text(
                        'ಕಾನ್ಫಿಗರೇಶನ್ ದೋಷ',
                        style: TextStyle(
                          fontSize: 22,
                          fontWeight: FontWeight.bold,
                          color: Color(AppConstants.primaryColorValue),
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Configuration Error',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: Colors.black54,
                        ),
                      ),
                      const SizedBox(height: 16),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.red.shade50,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: Colors.red.shade200),
                        ),
                        child: Text(
                          errorMessage,
                          style: TextStyle(
                            fontSize: 14,
                            color: Colors.red.shade900,
                            fontWeight: FontWeight.w500,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                      const SizedBox(height: 16),
                      const Text(
                        'ರಿಲೀಸ್ ಬಿಲ್ಡ್‌ಗಳಲ್ಲಿ ಅಧಿಕೃತ ಸರ್ವರ್ ವಿಳಾಸ ಮತ್ತು ಸುರಕ್ಷಿತ ಕೀ ಅಗತ್ಯವಿದೆ.\n'
                        'Release builds require an authoritative HTTPS endpoint and valid anonymous key.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 12,
                          color: Colors.black45,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
