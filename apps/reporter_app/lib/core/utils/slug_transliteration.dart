/// Kannada to Latin transliteration utility conforming to Phase 1 Option A slug specifications.
/// Example: "ಮಡಿಕೇರಿ ಮಳೆ ಹಾನಿ" -> "madikeri-male-haani"
class SlugTransliteration {
  static final Map<String, String> _vowels = {
    'ಅ': 'a', 'ಆ': 'aa', 'ಇ': 'i', 'ಈ': 'ee', 'ಉ': 'u', 'ಊ': 'oo',
    'ಋ': 'ru', 'ಎ': 'e', 'ಏ': 'e', 'ಐ': 'ai', 'ಒ': 'o', 'ಓ': 'o', 'ಔ': 'au',
    'ಅಂ': 'am', 'ಅಃ': 'ah',
  };

  static final Map<String, String> _vowelSigns = {
    'ಾ': 'aa', 'ಿ': 'i', 'ೀ': 'ee', 'ು': 'u', 'ೂ': 'oo',
    'ೃ': 'ru', 'ೆ': 'e', 'ೇ': 'e', 'ೈ': 'ai', 'ೊ': 'o', 'ೋ': 'o', 'ೌ': 'au',
    'ಂ': 'm', 'ಃ': 'h',
  };

  static final Map<String, String> _consonants = {
    'ಕ': 'ka', 'ಖ': 'kha', 'ಗ': 'ga', 'ಘ': 'gha', 'ಙ': 'nga',
    'ಚ': 'cha', 'ಛ': 'chha', 'ಜ': 'ja', 'ಝ': 'jha', 'ಞ': 'nya',
    'ಟ': 'ta', 'ಠ': 'tha', 'ಡ': 'da', 'ಢ': 'dha', 'ಣ': 'na',
    'ತ': 'tha', 'ಥ': 'thha', 'ದ': 'da', 'ಧ': 'dha', 'ನ': 'na',
    'ಪ': 'pa', 'ಫ': 'pha', 'ಬ': 'ba', 'ಭ': 'bha', 'ಮ': 'ma',
    'ಯ': 'ya', 'ರ': 'ra', 'ಱ': 'ra', 'ಲ': 'la', 'ವ': 'va',
    'ಶ': 'sha', 'ಷ': 'sha', 'ಸ': 'sa', 'ಹ': 'ha', 'ಳ': 'la',
  };

  static const String _virama = '್';

  /// Transliterates Kannada text into a clean, URL-safe English slug.
  static String generateSlug(String kannadaText) {
    if (kannadaText.trim().isEmpty) return '';

    final StringBuffer buffer = StringBuffer();
    final runes = kannadaText.runes.toList();
    int i = 0;

    while (i < runes.length) {
      final char = String.fromCharCode(runes[i]);

      // Check independent vowels
      if (_vowels.containsKey(char)) {
        buffer.write(_vowels[char]);
        i++;
        continue;
      }

      // Check consonants
      if (_consonants.containsKey(char)) {
        final base = _consonants[char]!;
        // Lookahead for virama (halant) or vowel sign
        if (i + 1 < runes.length) {
          final nextChar = String.fromCharCode(runes[i + 1]);
          if (nextChar == _virama) {
            // Remove inherent 'a'
            buffer.write(base.substring(0, base.length - 1));
            i += 2;
            continue;
          } else if (_vowelSigns.containsKey(nextChar)) {
            // Replace inherent 'a' with vowel sign sound
            buffer.write(base.substring(0, base.length - 1));
            buffer.write(_vowelSigns[nextChar]);
            i += 2;
            continue;
          }
        }
        buffer.write(base);
        i++;
        continue;
      }

      // Check standalone vowel signs (rare without base consonant)
      if (_vowelSigns.containsKey(char)) {
        buffer.write(_vowelSigns[char]);
        i++;
        continue;
      }

      // Preserve ASCII letters and digits
      if (RegExp(r'[a-zA-Z0-9]').hasMatch(char)) {
        buffer.write(char.toLowerCase());
        i++;
        continue;
      }

      // Whitespace and separators map to hyphen
      if (RegExp(r'[\s\-_,.:;!?/\\|]').hasMatch(char)) {
        buffer.write('-');
        i++;
        continue;
      }

      // Skip unhandled characters
      i++;
    }

    // Clean up duplicate hyphens and trim edges
    final rawSlug = buffer.toString().toLowerCase();
    final cleaned = rawSlug
        .replaceAll(RegExp(r'-+'), '-')
        .replaceAll(RegExp(r'^-+|-+$'), '');

    return cleaned;
  }
}
