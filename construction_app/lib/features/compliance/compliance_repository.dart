import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/providers.dart';

final complianceReportProvider = FutureProvider<Map<String, dynamic>>((ref) async {
  final data = await ref.watch(apiClientProvider).query('''
query {
  complianceReport {
    generatedAt totalRules verifiedRules reviewRequired missingEvidence expiredEvidence
    rules {
      id code title jurisdiction { code name }
      versions {
        id version legalSource provision effectiveFrom effectiveTo evidenceType reviewStatus
        evidence { id title notes fileKey issuedAt expiresAt status createdAt recordedByName }
        reviews { reviewerName credentials outcome note reviewedAt }
      }
    }
  }
}''');
  return data['complianceReport'] as Map<String, dynamic>;
});
