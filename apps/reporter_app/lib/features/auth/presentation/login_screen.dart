import 'package:flutter/material.dart';
import '../../../core/theme/app_theme.dart';
import '../../branding/presentation/widgets/brand_header.dart';
import '../data/auth_repository.dart';

class LoginScreen extends StatefulWidget {
  final AuthRepository authRepository;
  final VoidCallback onLoginSuccess;

  const LoginScreen({
    super.key,
    required this.authRepository,
    required this.onLoginSuccess,
  });

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _totpController = TextEditingController();

  bool _isLoading = false;
  String? _errorMessage;
  bool _isKannada = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _totpController.dispose();
    super.dispose();
  }

  Future<void> _handleLogin() async {
    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    final result = await widget.authRepository.login(
      email: _emailController.text,
      password: _passwordController.text,
    );

    setState(() {
      _isLoading = false;
    });

    if (result.isSuccess) {
      widget.onLoginSuccess();
    } else if (result.needsMfaChallenge) {
      _showMfaDialog(result.mfaFactorId!, result.user!);
    } else {
      setState(() {
        _errorMessage = result.errorMessage;
      });
    }
  }

  void _showMfaDialog(String factorId, StaffUser user) {
    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (ctx) {
        return AlertDialog(
          title: Text(
            _isKannada ? 'ದ್ವಿಮುಖ ದೃಢೀಕರಣ (MFA)' : 'Two-Factor Authentication',
            style: const TextStyle(fontFamily: AppTheme.fontKannada),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                _isKannada
                    ? 'ಸಂಪಾದಕ ಖಾತೆಗಾಗಿ Google Authenticator ಕೋಡ್ ನಮೂದಿಸಿ:'
                    : 'Enter the 6-digit TOTP code from your authenticator app:',
                style: const TextStyle(fontFamily: AppTheme.fontKannada),
              ),
              const SizedBox(height: 16),
              TextField(
                controller: _totpController,
                keyboardType: TextInputType.number,
                maxLength: 6,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 24, letterSpacing: 8),
                decoration: const InputDecoration(
                  hintText: '000000',
                  counterText: '',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: Text(_isKannada ? 'ರದ್ದುಮಾಡಿ' : 'Cancel'),
            ),
            ElevatedButton(
              onPressed: () async {
                Navigator.pop(ctx);
                setState(() => _isLoading = true);
                final verifyResult = await widget.authRepository.verifyMfaCode(
                  factorId: factorId,
                  totpCode: _totpController.text,
                  user: user,
                );
                setState(() => _isLoading = false);

                if (verifyResult.isSuccess) {
                  widget.onLoginSuccess();
                } else {
                  setState(() {
                    _errorMessage = verifyResult.errorMessage;
                  });
                }
              },
              child: Text(_isKannada ? 'ದೃಢೀಕರಿಸಿ' : 'Verify'),
            ),
          ],
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppTheme.lightSurface,
      appBar: AppBar(
        title: BrandHeader(
          isCompact: true,
          isKannada: _isKannada,
          textColor: Colors.white,
        ),
        actions: [
          TextButton(
            onPressed: () {
              setState(() => _isKannada = !_isKannada);
            },
            child: Text(
              _isKannada ? 'EN' : 'ಕನ್ನಡ',
              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
            ),
          ),
        ],
      ),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24.0),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 400),
            child: Card(
              child: Padding(
                padding: const EdgeInsets.all(24.0),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    BrandHeader(
                      isCompact: false,
                      isKannada: _isKannada,
                      showTagline: true,
                    ),
                    const SizedBox(height: 16),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: AppTheme.primaryColor.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        _isKannada ? 'ಸುದ್ದಿಮನೆ ಸಿಬ್ಬಂದಿ ಲಾಗಿನ್' : 'Newsroom Staff Login',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.bold,
                          color: AppTheme.primaryColor,
                        ),
                      ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      _isKannada
                          ? 'ವರದಿಗಾರರು ಮತ್ತು ಸಂಪಾದಕರಿಗೆ ಮಾತ್ರ'
                          : 'Reporters and Editors only',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 13,
                        color: Colors.grey.shade600,
                      ),
                    ),
                    const SizedBox(height: 24),
                    if (_errorMessage != null) ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.red.shade50,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: Colors.red.shade200),
                        ),
                        child: Text(
                          _errorMessage!,
                          style: TextStyle(color: Colors.red.shade800, fontSize: 13),
                        ),
                      ),
                      const SizedBox(height: 16),
                    ],
                    TextField(
                      controller: _emailController,
                      keyboardType: TextInputType.emailAddress,
                      decoration: InputDecoration(
                        labelText: _isKannada ? 'ಇಮೇಲ್ ವಿಳಾಸ' : 'Email Address',
                        prefixIcon: const Icon(Icons.email_outlined),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: _passwordController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: _isKannada ? 'ಪಾಸ್‌ವರ್ಡ್' : 'Password',
                        prefixIcon: const Icon(Icons.lock_outline),
                      ),
                    ),
                    const SizedBox(height: 24),
                    ElevatedButton(
                      onPressed: _isLoading ? null : _handleLogin,
                      child: _isLoading
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text(_isKannada ? 'ಲಾಗಿನ್ ಮಾಡಿ' : 'Sign In'),
                    ),
                    const SizedBox(height: 16),
                    Text(
                      _isKannada
                          ? 'ನೆಟ್‌ವರ್ಕ್ ಇಲ್ಲದಿದ್ದರೂ ಹಿಂದಿನ ಕರಡುಗಳನ್ನು ವೀಕ್ಷಿಸಬಹುದು.'
                          : 'Offline drafts are accessible without internet.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 12, color: Colors.grey.shade500),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
