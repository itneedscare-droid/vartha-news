/// Utilities for validating category UUIDs and resolving legacy synthetic IDs.
class SyntheticCategoryMapping {
  /// Regular expression for standard UUID (v4 / v1)
  static final RegExp uuidRegex = RegExp(
    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
  );

  /// Returns true if [id] is a valid non-empty UUID string.
  static bool isValidUuid(String? id) {
    if (id == null) return false;
    return uuidRegex.hasMatch(id.trim());
  }

  /// Known synthetic category identifiers previously seeded in legacy client builds.
  /// Used solely for deterministic, unambiguous backward-compatibility mapping.
  static const Map<String, Map<String, String>> knownSyntheticCategories = {
    'cat-1': {'slug': 'district-news', 'nameKn': 'ಜಿಲ್ಲಾ ಸುದ್ದಿ', 'nameEn': 'District News'},
    'cat-2': {'slug': 'madikeri', 'nameKn': 'ಮಡಿಕೇರಿ', 'nameEn': 'Madikeri'},
    'cat-3': {'slug': 'virajpet', 'nameKn': 'ವಿರಾಜಪೇಟೆ', 'nameEn': 'Virajpet'},
    'cat-4': {'slug': 'somwarpet', 'nameKn': 'ಸೋಮವಾರಪೇಟೆ', 'nameEn': 'Somwarpet'},
    'cat-5': {'slug': 'coffee-agriculture', 'nameKn': 'ಕಾಫಿ & ಕೃಷಿ', 'nameEn': 'Coffee & Agriculture'},
    'cat-6': {'slug': 'rain-weather', 'nameKn': 'ಮಳೆ & ಹವಾಮಾನ', 'nameEn': 'Rain & Weather'},
    'cat-7': {'slug': 'tourism', 'nameKn': 'ಪ್ರವಾಸೋದ್ಯಮ', 'nameEn': 'Tourism'},
    'cat-8': {'slug': 'politics', 'nameKn': 'ರಾಜಕೀಯ', 'nameEn': 'Politics'},
    'cat-9': {'slug': 'crime', 'nameKn': 'ಅಪರಾಧ', 'nameEn': 'Crime'},
    'cat-10': {'slug': 'sports', 'nameKn': 'ಕ್ರೀಡೆ', 'nameEn': 'Sports'},
  };

  /// Resolves [categoryId] to a verified authoritative backend UUID.
  ///
  /// Rules:
  /// 1. If [categoryId] is already a valid UUID, returns it immediately.
  /// 2. If [categoryId] matches a known synthetic identifier, searches
  ///    [authoritativeCategories] for an unambiguous 1-to-1 match by slug or exact Kannada name.
  /// 3. If mapping is ambiguous (0 matches or >1 match), returns `null` to ensure
  ///    no synthetic ID is sent to PostgreSQL and no arbitrary category is guessed.
  static String? resolveToUuid(
    String? categoryId,
    List<Map<String, dynamic>> authoritativeCategories,
  ) {
    if (categoryId == null || categoryId.trim().isEmpty) {
      return null;
    }

    final trimmed = categoryId.trim();

    // 1. If already a valid UUID, accept directly
    if (isValidUuid(trimmed)) {
      return trimmed;
    }

    // 2. Check if this is a known synthetic category
    final legacy = knownSyntheticCategories[trimmed];
    if (legacy == null) {
      return null; // Unknown non-UUID string
    }

    // 3. Attempt unambiguous match by slug
    final legacySlug = legacy['slug'];
    if (legacySlug != null && legacySlug.isNotEmpty) {
      final slugMatches = authoritativeCategories.where((c) {
        final cSlug = c['slug']?.toString().toLowerCase().trim();
        return cSlug == legacySlug.toLowerCase().trim();
      }).toList();

      if (slugMatches.length == 1) {
        final candidateId = slugMatches.first['id']?.toString();
        if (isValidUuid(candidateId)) {
          return candidateId;
        }
      }
    }

    // 4. Attempt unambiguous match by Kannada name
    final legacyNameKn = legacy['nameKn'];
    if (legacyNameKn != null && legacyNameKn.isNotEmpty) {
      final nameMatches = authoritativeCategories.where((c) {
        final cNameKn = c['nameKn']?.toString().trim() ?? c['name_kn']?.toString().trim();
        return cNameKn == legacyNameKn.trim();
      }).toList();

      if (nameMatches.length == 1) {
        final candidateId = nameMatches.first['id']?.toString();
        if (isValidUuid(candidateId)) {
          return candidateId;
        }
      }
    }

    // Ambiguous or missing match: do not guess
    return null;
  }
}
