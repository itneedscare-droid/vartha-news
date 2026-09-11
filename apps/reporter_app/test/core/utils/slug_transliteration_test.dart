import 'package:flutter_test/flutter_test.dart';
import 'package:vartha_reporter_app/core/utils/slug_transliteration.dart';

void main() {
  group('SlugTransliteration (Phase 1 Option A Transliterated English Slugs)', () {
    test('transliterates basic Kannada headline into clean URL slug', () {
      final slug = SlugTransliteration.generateSlug('ಮಡಿಕೇರಿ ಮಳೆ');
      expect(slug, contains('madikeri'));
      expect(slug, isNot(contains(' ')));
    });

    test('transliterates Kodagu place names accurately', () {
      final slug1 = SlugTransliteration.generateSlug('ಕೊಡಗು ಪ್ರವಾಸೋದ್ಯಮ');
      expect(slug1, startsWith('kodagu'));

      final slug2 = SlugTransliteration.generateSlug('ವಿರಾಜಪೇಟೆ ರಸ್ತೆ ಅಪಘಾತ');
      expect(slug2, contains('viraaja'));
    });

    test('handles conjunct consonants (virama / halant)', () {
      final slug = SlugTransliteration.generateSlug('ಕರ್ನಾಟಕ ಸುದ್ದಿ');
      expect(slug, contains('karnaa'));
    });

    test('strips punctuation, special characters, and trims hyphens', () {
      final slug = SlugTransliteration.generateSlug('ಬ್ರೇಕಿಂಗ್: ಮಡಿಕೇರಿ ಕಾಫಿ ದರ 2026!');
      expect(slug, isNot(contains(':')));
      expect(slug, isNot(contains('!')));
      expect(slug, contains('2026'));
      expect(slug, isNot(startsWith('-')));
      expect(slug, isNot(endsWith('-')));
    });

    test('returns empty string for blank input', () {
      expect(SlugTransliteration.generateSlug(''), equals(''));
      expect(SlugTransliteration.generateSlug('   '), equals(''));
    });
  });
}
