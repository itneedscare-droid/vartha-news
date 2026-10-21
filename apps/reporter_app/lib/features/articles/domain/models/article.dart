import 'package:flutter/material.dart';

/// Article domain model representing a news story across offline and remote states
class Article {
  final String id;
  final String title;
  final String slug;
  final String contentPlain;
  final dynamic contentJson;
  final String? excerpt;
  final String? categoryId;
  final String status; // draft, submitted, in_review, approved, changes_requested, scheduled, published
  final String priority; // breaking, high, normal, low
  final String? locationName;
  final double? locationLat;
  final double? locationLng;
  final String? authorId;
  final String? editorId;
  final String? editorialNotes; // Editorial feedback / review note
  final bool isLocallyModified;
  final DateTime? publishedAt;
  final DateTime? updatedAt;
  final DateTime? createdAt;

  const Article({
    required this.id,
    required this.title,
    required this.slug,
    this.contentPlain = '',
    this.contentJson,
    this.excerpt,
    this.categoryId,
    this.status = 'draft',
    this.priority = 'normal',
    this.locationName,
    this.locationLat,
    this.locationLng,
    this.authorId,
    this.editorId,
    this.editorialNotes,
    this.isLocallyModified = false,
    this.publishedAt,
    this.updatedAt,
    this.createdAt,
  });

  bool get isDraft => status == 'draft';
  bool get isSubmitted => status == 'submitted';
  bool get isInReview => status == 'in_review';
  bool get isApproved => status == 'approved';
  bool get isChangesRequested => status == 'changes_requested';
  bool get isPublished => status == 'published';
  bool get isBreaking => priority == 'breaking';

  /// Whether this article can be reopened and edited by the reporter
  bool get canEdit => isDraft || isChangesRequested;

  /// Whether this article has prominent editor revision feedback
  bool get hasRevisionFeedback =>
      isChangesRequested && editorialNotes != null && editorialNotes!.trim().isNotEmpty;

  String get statusKannada {
    switch (status.toLowerCase()) {
      case 'draft':
        return 'ಕರಡು (Draft)';
      case 'submitted':
        return 'ಸಲ್ಲಿಕೆಯಾಗಿದೆ (Submitted)';
      case 'in_review':
        return 'ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ (In Review)';
      case 'approved':
        return 'ಅನುಮೋದಿಸಲಾಗಿದೆ (Approved)';
      case 'changes_requested':
        return 'ಬದಲಾವಣೆ ಅಗತ್ಯ (Changes Req.)';
      case 'published':
        return 'ಪ್ರಕಟವಾಗಿದೆ (Published)';
      case 'scheduled':
        return 'ನಿಗದಿಯಾಗಿದೆ (Scheduled)';
      case 'retracted':
        return 'ಹಿಂತೆಗೆದುಕೊಳ್ಳಲಾಗಿದೆ (Retracted)';
      case 'deleted':
        return 'ಅಳಿಸಲಾಗಿದೆ (Deleted)';
      default:
        return status;
    }
  }

  Color get statusColor {
    switch (status.toLowerCase()) {
      case 'draft':
        return const Color(0xFF64748B); // Slate 500
      case 'submitted':
        return const Color(0xFFD97706); // Amber 600
      case 'in_review':
        return const Color(0xFF2563EB); // Blue 600
      case 'approved':
        return const Color(0xFF0F766E); // Teal 700
      case 'changes_requested':
        return const Color(0xFFE11D48); // Rose 600
      case 'published':
        return const Color(0xFF16A34A); // Green 600
      case 'scheduled':
        return const Color(0xFF7C3AED); // Violet 600
      default:
        return const Color(0xFF475569);
    }
  }

  Color get statusBgColor {
    switch (status.toLowerCase()) {
      case 'draft':
        return const Color(0xFFF1F5F9);
      case 'submitted':
        return const Color(0xFFFEF3C7);
      case 'in_review':
        return const Color(0xFFDBEAFE);
      case 'approved':
        return const Color(0xFFCCFBF1);
      case 'changes_requested':
        return const Color(0xFFFFE4E6);
      case 'published':
        return const Color(0xFFDCFCE7);
      case 'scheduled':
        return const Color(0xFFEDE9FE);
      default:
        return const Color(0xFFF8FAFC);
    }
  }

  static String? _extractFeedback(Map<String, dynamic> data) {
    // 1. Direct editorial notes if already flattened
    if (data['editorialNotes'] != null && data['editorialNotes'].toString().trim().isNotEmpty) {
      return data['editorialNotes'].toString().trim();
    }
    if (data['editorial_notes'] != null && data['editorial_notes'].toString().trim().isNotEmpty) {
      return data['editorial_notes'].toString().trim();
    }

    // 2. Authoritative editor feedback from ai_generated_fields.review_note
    final aiFields = data['ai_generated_fields'];
    if (aiFields is Map<String, dynamic>) {
      final note = aiFields['review_note']?.toString();
      if (note != null && note.trim().isNotEmpty) {
        return note.trim();
      }
    }

    return null;
  }

  static DateTime? _parseDate(dynamic val) {
    if (val == null) return null;
    if (val is DateTime) return val;
    if (val is String && val.isNotEmpty) {
      return DateTime.tryParse(val);
    }
    return null;
  }

  factory Article.fromDb(Map<String, dynamic> map) {
    return Article(
      id: map['id']?.toString() ?? '',
      title: map['title']?.toString() ?? '',
      slug: map['slug']?.toString() ?? '',
      contentPlain: map['contentPlain']?.toString() ?? map['content_plain']?.toString() ?? '',
      contentJson: map['contentJson'] ?? map['content'],
      excerpt: map['excerpt']?.toString(),
      categoryId: map['categoryId']?.toString() ?? map['category_id']?.toString(),
      status: map['status']?.toString() ?? 'draft',
      priority: map['priority']?.toString() ?? 'normal',
      locationName: map['locationName']?.toString() ?? map['location_name']?.toString(),
      locationLat: (map['locationLat'] ?? map['location_lat']) as double?,
      locationLng: (map['locationLng'] ?? map['location_lng']) as double?,
      authorId: map['author_id']?.toString() ?? map['authorId']?.toString(),
      editorId: map['editor_id']?.toString() ?? map['editorId']?.toString(),
      editorialNotes: _extractFeedback(map),
      isLocallyModified: map['isLocallyModified'] == true || map['isLocallyModified'] == 1,
      publishedAt: _parseDate(map['publishedAt'] ?? map['published_at']),
      updatedAt: _parseDate(map['updatedAt'] ?? map['updated_at']),
      createdAt: _parseDate(map['createdAt'] ?? map['created_at']),
    );
  }

  factory Article.fromSupabase(Map<String, dynamic> json) {
    return Article(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      slug: json['slug']?.toString() ?? '',
      contentPlain: json['content_plain']?.toString() ?? '',
      contentJson: json['content'],
      excerpt: json['excerpt']?.toString(),
      categoryId: json['category_id']?.toString(),
      status: json['status']?.toString() ?? 'draft',
      priority: json['priority']?.toString() ?? 'normal',
      locationName: json['location_name']?.toString(),
      locationLat: json['location_lat'] != null ? (json['location_lat'] as num).toDouble() : null,
      locationLng: json['location_lng'] != null ? (json['location_lng'] as num).toDouble() : null,
      authorId: json['author_id']?.toString(),
      editorId: json['editor_id']?.toString(),
      editorialNotes: _extractFeedback(json),
      isLocallyModified: false,
      publishedAt: _parseDate(json['published_at']),
      updatedAt: _parseDate(json['updated_at']),
      createdAt: _parseDate(json['created_at']),
    );
  }

  Map<String, dynamic> toDb() {
    return {
      'id': id,
      'title': title,
      'slug': slug,
      'contentPlain': contentPlain,
      'contentJson': contentJson?.toString() ?? '{}',
      'excerpt': excerpt,
      'categoryId': categoryId,
      'status': status,
      'priority': priority,
      'locationName': locationName,
      'locationLat': locationLat,
      'locationLng': locationLng,
      'author_id': authorId,
      'editor_id': editorId,
      'editorialNotes': editorialNotes,
      'isLocallyModified': isLocallyModified,
      'publishedAt': publishedAt?.toIso8601String(),
      'updatedAt': updatedAt?.toIso8601String() ?? DateTime.now().toIso8601String(),
      'createdAt': createdAt?.toIso8601String(),
    };
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'title': title,
      'slug': slug,
      'contentPlain': contentPlain,
      'content_plain': contentPlain,
      'categoryId': categoryId,
      'category_id': categoryId,
      'status': status,
      'priority': priority,
      'locationName': locationName,
      'location_name': locationName,
      'locationLat': locationLat,
      'location_lat': locationLat,
      'locationLng': locationLng,
      'location_lng': locationLng,
      'author_id': authorId,
      'editor_id': editorId,
      'editorialNotes': editorialNotes,
      'isLocallyModified': isLocallyModified,
      'published_at': publishedAt?.toIso8601String(),
      'updated_at': updatedAt?.toIso8601String(),
      'created_at': createdAt?.toIso8601String(),
    };
  }

  Article copyWith({
    String? id,
    String? title,
    String? slug,
    String? contentPlain,
    dynamic contentJson,
    String? excerpt,
    String? categoryId,
    String? status,
    String? priority,
    String? locationName,
    double? locationLat,
    double? locationLng,
    String? authorId,
    String? editorId,
    String? editorialNotes,
    bool? isLocallyModified,
    DateTime? publishedAt,
    DateTime? updatedAt,
    DateTime? createdAt,
  }) {
    return Article(
      id: id ?? this.id,
      title: title ?? this.title,
      slug: slug ?? this.slug,
      contentPlain: contentPlain ?? this.contentPlain,
      contentJson: contentJson ?? this.contentJson,
      excerpt: excerpt ?? this.excerpt,
      categoryId: categoryId ?? this.categoryId,
      status: status ?? this.status,
      priority: priority ?? this.priority,
      locationName: locationName ?? this.locationName,
      locationLat: locationLat ?? this.locationLat,
      locationLng: locationLng ?? this.locationLng,
      authorId: authorId ?? this.authorId,
      editorId: editorId ?? this.editorId,
      editorialNotes: editorialNotes ?? this.editorialNotes,
      isLocallyModified: isLocallyModified ?? this.isLocallyModified,
      publishedAt: publishedAt ?? this.publishedAt,
      updatedAt: updatedAt ?? this.updatedAt,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}
