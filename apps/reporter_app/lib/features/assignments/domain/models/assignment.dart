import 'package:flutter/material.dart';

/// Editorial assignment model representing an assignment from the newsroom
class Assignment {
  final String id;
  final String title;
  final String? description;
  final String? assignedTo;
  final String? articleId;
  final String priority; // urgent, high, normal, low
  final String status; // assigned, in_progress, submitted, completed, cancelled
  final DateTime? deadline;
  final String? instructions;
  final String? createdBy;
  final DateTime? createdAt;
  final DateTime? updatedAt;

  const Assignment({
    required this.id,
    required this.title,
    this.description,
    this.assignedTo,
    this.articleId,
    this.priority = 'normal',
    this.status = 'assigned',
    this.deadline,
    this.instructions,
    this.createdBy,
    this.createdAt,
    this.updatedAt,
  });

  bool get isUrgent => priority.toLowerCase() == 'urgent';
  bool get isHigh => priority.toLowerCase() == 'high';
  bool get isActive => status == 'assigned' || status == 'in_progress';
  bool get isInProgress => status == 'in_progress';
  bool get isSubmitted => status == 'submitted';
  bool get isCompleted => status == 'completed';
  bool get isCancelled => status == 'cancelled';

  bool get isOverdue =>
      deadline != null && deadline!.isBefore(DateTime.now()) && isActive;

  String get priorityKannada {
    switch (priority.toLowerCase()) {
      case 'urgent':
        return 'ತುರ್ತು (Urgent)';
      case 'high':
        return 'ಹೆಚ್ಚು (High)';
      case 'low':
        return 'ಕಡಿಮೆ (Low)';
      case 'normal':
      default:
        return 'ಸಾಮಾನ್ಯ (Normal)';
    }
  }

  String get statusKannada {
    switch (status.toLowerCase()) {
      case 'assigned':
        return 'ನಿಯೋಜಿಸಲಾಗಿದೆ (Assigned)';
      case 'in_progress':
        return 'ಪ್ರಗತಿಯಲ್ಲಿದೆ (In Progress)';
      case 'submitted':
        return 'ಸಲ್ಲಿಸಲಾಗಿದೆ (Submitted)';
      case 'completed':
        return 'ಪೂರ್ಣಗೊಂಡಿದೆ (Completed)';
      case 'cancelled':
        return 'ರದ್ದುಗೊಳಿಸಲಾಗಿದೆ (Cancelled)';
      default:
        return status;
    }
  }

  Color get priorityColor {
    switch (priority.toLowerCase()) {
      case 'urgent':
        return const Color(0xFFDC2626); // Red 600
      case 'high':
        return const Color(0xFFEA580C); // Orange 600
      case 'low':
        return const Color(0xFF64748B); // Slate 500
      case 'normal':
      default:
        return const Color(0xFF2563EB); // Blue 600
    }
  }

  Color get statusColor {
    switch (status.toLowerCase()) {
      case 'assigned':
        return const Color(0xFF4338CA); // Indigo 700
      case 'in_progress':
        return const Color(0xFFD97706); // Amber 600
      case 'submitted':
        return const Color(0xFF0F766E); // Teal 700
      case 'completed':
        return const Color(0xFF15803D); // Green 700
      case 'cancelled':
        return const Color(0xFF64748B); // Slate 500
      default:
        return const Color(0xFF475569);
    }
  }

  factory Assignment.fromJson(Map<String, dynamic> json) {
    DateTime? parseDate(dynamic val) {
      if (val == null) return null;
      if (val is DateTime) return val;
      if (val is String && val.isNotEmpty) {
        return DateTime.tryParse(val);
      }
      return null;
    }

    return Assignment(
      id: json['id']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      description: json['description']?.toString(),
      assignedTo: json['assigned_to']?.toString() ?? json['assignedTo']?.toString(),
      articleId: json['article_id']?.toString() ?? json['articleId']?.toString(),
      priority: json['priority']?.toString() ?? 'normal',
      status: json['status']?.toString() ?? 'assigned',
      deadline: parseDate(json['deadline']),
      instructions: json['instructions']?.toString(),
      createdBy: json['created_by']?.toString() ?? json['createdBy']?.toString(),
      createdAt: parseDate(json['created_at'] ?? json['createdAt']),
      updatedAt: parseDate(json['updated_at'] ?? json['updatedAt']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'title': title,
      'description': description,
      'assigned_to': assignedTo,
      'article_id': articleId,
      'priority': priority,
      'status': status,
      'deadline': deadline?.toIso8601String(),
      'instructions': instructions,
      'created_by': createdBy,
      'created_at': createdAt?.toIso8601String(),
      'updated_at': updatedAt?.toIso8601String(),
    };
  }

  Map<String, dynamic> toDb() {
    return {
      'id': id,
      'title': title,
      'description': description,
      'priority': priority,
      'status': status,
      'deadline': deadline?.toIso8601String(),
      'instructions': instructions,
      'linkedArticleId': articleId,
      'assigned_to': assignedTo,
      'created_by': createdBy,
      'created_at': createdAt?.toIso8601String(),
      'updated_at': updatedAt?.toIso8601String() ?? DateTime.now().toIso8601String(),
    };
  }

  Assignment copyWith({
    String? id,
    String? title,
    String? description,
    String? assignedTo,
    String? articleId,
    String? priority,
    String? status,
    DateTime? deadline,
    String? instructions,
    String? createdBy,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Assignment(
      id: id ?? this.id,
      title: title ?? this.title,
      description: description ?? this.description,
      assignedTo: assignedTo ?? this.assignedTo,
      articleId: articleId ?? this.articleId,
      priority: priority ?? this.priority,
      status: status ?? this.status,
      deadline: deadline ?? this.deadline,
      instructions: instructions ?? this.instructions,
      createdBy: createdBy ?? this.createdBy,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}
