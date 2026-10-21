import 'dart:convert';
import 'package:flutter/material.dart';

/// Authoritative Publication Branding Model for Vartha Newsroom
///
/// Encapsulates publication identity synchronized dynamically from
/// the Chief Editor site settings in Supabase without requiring an APK rebuild.
class PublicationBranding {
  final String siteNameKn;
  final String siteNameEn;
  final String siteTaglineKn;
  final String siteTaglineEn;
  final String primaryColorHex;
  final String secondaryColorHex;
  final String? logoUrl;
  final String? logoMobileUrl;
  final String copyrightTextKn;
  final String copyrightTextEn;
  final DateTime? fetchedAt;

  const PublicationBranding({
    required this.siteNameKn,
    required this.siteNameEn,
    required this.siteTaglineKn,
    required this.siteTaglineEn,
    required this.primaryColorHex,
    required this.secondaryColorHex,
    this.logoUrl,
    this.logoMobileUrl,
    required this.copyrightTextKn,
    required this.copyrightTextEn,
    this.fetchedAt,
  });

  /// Authoritative fallback defaults preserving Vartha Kodagu identity
  factory PublicationBranding.defaults() {
    return const PublicationBranding(
      siteNameKn: 'ವಾರ್ತಾ',
      siteNameEn: 'Vartha',
      siteTaglineKn: 'ಕೊಡಗಿನ ಧ್ವನಿ',
      siteTaglineEn: 'The Voice of Kodagu',
      primaryColorHex: '#1a365d',
      secondaryColorHex: '#e53e3e',
      logoUrl: null,
      logoMobileUrl: null,
      copyrightTextKn: '© 2026 ವಾರ್ತಾ',
      copyrightTextEn: '© 2026 Vartha',
      fetchedAt: null,
    );
  }

  /// Publication name in chosen language
  String name({bool isKannada = true}) => isKannada ? siteNameKn : siteNameEn;

  /// Publication tagline in chosen language
  String tagline({bool isKannada = true}) => isKannada ? siteTaglineKn : siteTaglineEn;

  /// Reporter application full title
  String reporterAppTitle({bool isKannada = true}) {
    if (isKannada) {
      return '$siteNameKn ವರದಿಗಾರ';
    } else {
      return '$siteNameEn Reporter';
    }
  }

  /// Preferred logo URL (mobile logo preferred if present, else standard logo)
  String? get effectiveLogoUrl {
    if (logoMobileUrl != null && logoMobileUrl!.trim().isNotEmpty) {
      return logoMobileUrl!.trim();
    }
    if (logoUrl != null && logoUrl!.trim().isNotEmpty) {
      return logoUrl!.trim();
    }
    return null;
  }

  /// Dynamic Primary Brand Color with safe hex parser and fallback
  Color get primaryColor => _parseHexColor(primaryColorHex, const Color(0xFF1A365D));

  /// Dynamic Secondary / Accent Brand Color with safe hex parser and fallback
  Color get secondaryColor => _parseHexColor(secondaryColorHex, const Color(0xFFE53E3E));

  static Color _parseHexColor(String hexString, Color fallback) {
    try {
      final buffer = StringBuffer();
      var clean = hexString.replaceAll('#', '').trim();
      if (clean.length == 6) buffer.write('ff');
      buffer.write(clean);
      return Color(int.parse(buffer.toString(), radix: 16));
    } catch (_) {
      return fallback;
    }
  }

  static String _cleanVal(dynamic val) {
    if (val == null) return '';
    if (val is String) {
      var str = val.trim();
      if (str.startsWith('"') && str.endsWith('"') && str.length >= 2) {
        try {
          final decoded = jsonDecode(str);
          if (decoded is String) return decoded;
        } catch (_) {}
      }
      return str;
    }
    return val.toString();
  }

  /// Parses rows returned from Supabase `site_settings`
  factory PublicationBranding.fromSiteSettings(List<Map<String, dynamic>> rows) {
    final map = <String, String>{};
    for (final row in rows) {
      final key = row['key'] as String?;
      if (key != null) {
        map[key] = _cleanVal(row['value']);
      }
    }

    return PublicationBranding(
      siteNameKn: (map['site_name_kn']?.isNotEmpty == true) ? map['site_name_kn']! : 'ವಾರ್ತಾ',
      siteNameEn: (map['site_name_en']?.isNotEmpty == true) ? map['site_name_en']! : 'Vartha',
      siteTaglineKn: (map['site_tagline_kn']?.isNotEmpty == true) ? map['site_tagline_kn']! : 'ಕೊಡಗಿನ ಧ್ವನಿ',
      siteTaglineEn: (map['site_tagline_en']?.isNotEmpty == true) ? map['site_tagline_en']! : 'The Voice of Kodagu',
      primaryColorHex: (map['primary_color']?.isNotEmpty == true) ? map['primary_color']! : '#1a365d',
      secondaryColorHex: (map['secondary_color']?.isNotEmpty == true) ? map['secondary_color']! : '#e53e3e',
      logoUrl: (map['logo_url']?.isNotEmpty == true) ? map['logo_url'] : null,
      logoMobileUrl: (map['logo_mobile_url']?.isNotEmpty == true) ? map['logo_mobile_url'] : null,
      copyrightTextKn: (map['copyright_text_kn']?.isNotEmpty == true) ? map['copyright_text_kn']! : '© 2026 ವಾರ್ತಾ',
      copyrightTextEn: (map['copyright_text_en']?.isNotEmpty == true) ? map['copyright_text_en']! : '© 2026 Vartha',
      fetchedAt: DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'site_name_kn': siteNameKn,
      'site_name_en': siteNameEn,
      'site_tagline_kn': siteTaglineKn,
      'site_tagline_en': siteTaglineEn,
      'primary_color': primaryColorHex,
      'secondary_color': secondaryColorHex,
      'logo_url': logoUrl,
      'logo_mobile_url': logoMobileUrl,
      'copyright_text_kn': copyrightTextKn,
      'copyright_text_en': copyrightTextEn,
      'fetched_at': fetchedAt?.toIso8601String(),
    };
  }

  factory PublicationBranding.fromJson(Map<String, dynamic> json) {
    return PublicationBranding(
      siteNameKn: json['site_name_kn'] as String? ?? 'ವಾರ್ತಾ',
      siteNameEn: json['site_name_en'] as String? ?? 'Vartha',
      siteTaglineKn: json['site_tagline_kn'] as String? ?? 'ಕೊಡಗಿನ ಧ್ವನಿ',
      siteTaglineEn: json['site_tagline_en'] as String? ?? 'The Voice of Kodagu',
      primaryColorHex: json['primary_color'] as String? ?? '#1a365d',
      secondaryColorHex: json['secondary_color'] as String? ?? '#e53e3e',
      logoUrl: json['logo_url'] as String?,
      logoMobileUrl: json['logo_mobile_url'] as String?,
      copyrightTextKn: json['copyright_text_kn'] as String? ?? '© 2026 ವಾರ್ತಾ',
      copyrightTextEn: json['copyright_text_en'] as String? ?? '© 2026 Vartha',
      fetchedAt: json['fetched_at'] != null ? DateTime.tryParse(json['fetched_at'] as String) : null,
    );
  }

  PublicationBranding copyWith({
    String? siteNameKn,
    String? siteNameEn,
    String? siteTaglineKn,
    String? siteTaglineEn,
    String? primaryColorHex,
    String? secondaryColorHex,
    String? logoUrl,
    String? logoMobileUrl,
    String? copyrightTextKn,
    String? copyrightTextEn,
    DateTime? fetchedAt,
  }) {
    return PublicationBranding(
      siteNameKn: siteNameKn ?? this.siteNameKn,
      siteNameEn: siteNameEn ?? this.siteNameEn,
      siteTaglineKn: siteTaglineKn ?? this.siteTaglineKn,
      siteTaglineEn: siteTaglineEn ?? this.siteTaglineEn,
      primaryColorHex: primaryColorHex ?? this.primaryColorHex,
      secondaryColorHex: secondaryColorHex ?? this.secondaryColorHex,
      logoUrl: logoUrl ?? this.logoUrl,
      logoMobileUrl: logoMobileUrl ?? this.logoMobileUrl,
      copyrightTextKn: copyrightTextKn ?? this.copyrightTextKn,
      copyrightTextEn: copyrightTextEn ?? this.copyrightTextEn,
      fetchedAt: fetchedAt ?? this.fetchedAt,
    );
  }

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is PublicationBranding &&
          runtimeType == other.runtimeType &&
          siteNameKn == other.siteNameKn &&
          siteNameEn == other.siteNameEn &&
          siteTaglineKn == other.siteTaglineKn &&
          siteTaglineEn == other.siteTaglineEn &&
          primaryColorHex == other.primaryColorHex &&
          secondaryColorHex == other.secondaryColorHex &&
          logoUrl == other.logoUrl &&
          logoMobileUrl == other.logoMobileUrl &&
          copyrightTextKn == other.copyrightTextKn &&
          copyrightTextEn == other.copyrightTextEn;

  @override
  int get hashCode =>
      siteNameKn.hashCode ^
      siteNameEn.hashCode ^
      siteTaglineKn.hashCode ^
      siteTaglineEn.hashCode ^
      primaryColorHex.hashCode ^
      secondaryColorHex.hashCode ^
      logoUrl.hashCode ^
      logoMobileUrl.hashCode ^
      copyrightTextKn.hashCode ^
      copyrightTextEn.hashCode;
}
