import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/features/branding/domain/models/publication_branding.dart';
import 'package:vartha_reporter_app/features/branding/presentation/widgets/brand_header.dart';

void main() {
  group('BrandHeader Widget Tests', () {
    testWidgets('renders compact layout for AppBars with fallback icon', (tester) async {
      const branding = PublicationBranding(
        siteNameKn: 'ವಾರ್ತಾ ಲೈವ್',
        siteNameEn: 'Vartha Live',
        siteTaglineKn: 'ಧ್ವನಿ',
        siteTaglineEn: 'Voice',
        primaryColorHex: '#1a365d',
        secondaryColorHex: '#e53e3e',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            appBar: PreferredSize(
              preferredSize: Size.fromHeight(56),
              child: BrandHeader(
                isCompact: true,
                isKannada: true,
                brandingOverride: branding,
              ),
            ),
          ),
        ),
      );

      expect(find.text('ವಾರ್ತಾ ಲೈವ್ ವರದಿಗಾರ'), findsOneWidget);
      expect(find.byIcon(Icons.newspaper_rounded), findsOneWidget);
    });

    testWidgets('renders expanded layout with title and tagline in Kannada', (tester) async {
      const branding = PublicationBranding(
        siteNameKn: 'ಕೊಡಗು ವಾರ್ತಾ',
        siteNameEn: 'Kodagu News',
        siteTaglineKn: 'ಕೊಡಗಿನ ಹೆಮ್ಮೆ',
        siteTaglineEn: 'Pride of Kodagu',
        primaryColorHex: '#1a365d',
        secondaryColorHex: '#e53e3e',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: BrandHeader(
              isCompact: false,
              isKannada: true,
              brandingOverride: branding,
            ),
          ),
        ),
      );

      expect(find.text('ಕೊಡಗು ವಾರ್ತಾ'), findsOneWidget);
      expect(find.text('ಕೊಡಗಿನ ಹೆಮ್ಮೆ'), findsOneWidget);
      expect(find.byIcon(Icons.newspaper_rounded), findsOneWidget);
    });

    testWidgets('renders expanded layout in English when toggled', (tester) async {
      const branding = PublicationBranding(
        siteNameKn: 'ಕೊಡಗು ವಾರ್ತಾ',
        siteNameEn: 'Kodagu News',
        siteTaglineKn: 'ಕೊಡಗಿನ ಹೆಮ್ಮೆ',
        siteTaglineEn: 'Pride of Kodagu',
        primaryColorHex: '#1a365d',
        secondaryColorHex: '#e53e3e',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: BrandHeader(
              isCompact: false,
              isKannada: false,
              brandingOverride: branding,
            ),
          ),
        ),
      );

      expect(find.text('Kodagu News'), findsOneWidget);
      expect(find.text('Pride of Kodagu'), findsOneWidget);
    });

    testWidgets('gracefully falls back to newspaper icon when logoUrl is empty or fails', (tester) async {
      const branding = PublicationBranding(
        siteNameKn: 'ವಾರ್ತಾ',
        siteNameEn: 'Vartha',
        siteTaglineKn: 'ಧ್ವನಿ',
        siteTaglineEn: 'Voice',
        primaryColorHex: '#1a365d',
        secondaryColorHex: '#e53e3e',
        logoUrl: '',
        logoMobileUrl: '',
        copyrightTextKn: '© 2026',
        copyrightTextEn: '© 2026',
      );

      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: BrandHeader(
              isCompact: false,
              brandingOverride: branding,
            ),
          ),
        ),
      );

      // Verifies fallback icon is rendered safely
      expect(find.byIcon(Icons.newspaper_rounded), findsOneWidget);
      expect(find.text('ವಾರ್ತಾ'), findsOneWidget);
    });
  });
}
