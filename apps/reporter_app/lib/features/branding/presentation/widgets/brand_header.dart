import 'package:flutter/material.dart';
import '../../../../core/di/injection_container.dart';
import '../../../../core/theme/app_theme.dart';
import '../../data/branding_repository.dart';
import '../../domain/models/publication_branding.dart';

/// Reusable BrandHeader Widget
///
/// Dynamically displays the publication logo, publication name, and tagline.
/// In compact mode (`isCompact: true`), provides a horizontal layout designed for AppBars.
/// In standard mode (`isCompact: false`), provides a centered editorial layout for Login & Welcome surfaces.
class BrandHeader extends StatelessWidget {
  final bool isCompact;
  final bool isKannada;
  final bool showTagline;
  final Color? textColor;
  final PublicationBranding? brandingOverride;

  const BrandHeader({
    super.key,
    this.isCompact = false,
    this.isKannada = true,
    this.showTagline = true,
    this.textColor,
    this.brandingOverride,
  });

  @override
  Widget build(BuildContext context) {
    if (brandingOverride != null) {
      return _buildContent(context, brandingOverride!);
    }

    try {
      final repo = sl<BrandingRepository>();
      return ValueListenableBuilder<PublicationBranding>(
        valueListenable: repo.brandingNotifier,
        builder: (context, branding, _) {
          return _buildContent(context, branding);
        },
      );
    } catch (_) {
      // Graceful fallback if DI is not yet initialized or in isolated widget test
      return _buildContent(context, PublicationBranding.defaults());
    }
  }

  Widget _buildContent(BuildContext context, PublicationBranding branding) {
    if (isCompact) {
      return _buildCompact(branding);
    }
    return _buildExpanded(branding);
  }

  Widget _buildLogoOrIcon(PublicationBranding branding, {required double size, required double iconSize, bool inAppBar = false}) {
    final logoUrl = branding.effectiveLogoUrl;

    if (logoUrl != null && logoUrl.isNotEmpty) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(6),
        child: Image.network(
          logoUrl,
          width: size,
          height: size,
          fit: BoxFit.contain,
          errorBuilder: (context, error, stackTrace) {
            // Graceful fallback to newspaper icon when logo load fails
            return _buildFallbackIcon(branding, size: size, iconSize: iconSize, inAppBar: inAppBar);
          },
          loadingBuilder: (context, child, progress) {
            if (progress == null) return child;
            return SizedBox(
              width: size,
              height: size,
              child: Center(
                child: SizedBox(
                  width: iconSize * 0.6,
                  height: iconSize * 0.6,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    value: progress.expectedTotalBytes != null
                        ? progress.cumulativeBytesLoaded / progress.expectedTotalBytes!
                        : null,
                  ),
                ),
              ),
            );
          },
        ),
      );
    }

    return _buildFallbackIcon(branding, size: size, iconSize: iconSize, inAppBar: inAppBar);
  }

  Widget _buildFallbackIcon(PublicationBranding branding, {required double size, required double iconSize, bool inAppBar = false}) {
    if (inAppBar) {
      return Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.15),
          borderRadius: BorderRadius.circular(6),
        ),
        child: Icon(Icons.newspaper_rounded, size: iconSize, color: Colors.white),
      );
    }

    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: branding.primaryColor.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(
        Icons.newspaper_rounded,
        size: iconSize,
        color: branding.primaryColor,
      ),
    );
  }

  Widget _buildCompact(PublicationBranding branding) {
    final title = branding.reporterAppTitle(isKannada: isKannada);
    final effectiveColor = textColor ?? Colors.white;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        _buildLogoOrIcon(branding, size: 28, iconSize: 18, inAppBar: true),
        const SizedBox(width: 10),
        Flexible(
          child: Text(
            title,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.bold,
              color: effectiveColor,
              fontFamily: isKannada ? AppTheme.fontKannada : null,
            ),
          ),
        ),
      ],
    );
  }

  Widget _buildExpanded(PublicationBranding branding) {
    final pubName = branding.name(isKannada: isKannada);
    final tagline = branding.tagline(isKannada: isKannada);

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        _buildLogoOrIcon(branding, size: 64, iconSize: 36, inAppBar: false),
        const SizedBox(height: 12),
        Text(
          pubName,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.bold,
            color: branding.primaryColor,
            fontFamily: isKannada ? AppTheme.fontKannada : null,
          ),
        ),
        if (showTagline && tagline.isNotEmpty) ...[
          const SizedBox(height: 4),
          Text(
            tagline,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: AppTheme.neutralSubtext,
            ),
          ),
        ],
      ],
    );
  }
}
