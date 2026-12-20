import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import '../../core/sync/outbox_service.dart';
import '../../core/sync/sync_service.dart';
import '../../core/widgets/retry_view.dart';
import '../../l10n/app_localizations.dart';
import 'store_repository.dart';

class StoresScreen extends ConsumerStatefulWidget {
  const StoresScreen({super.key});

  @override
  ConsumerState<StoresScreen> createState() => _StoresScreenState();
}

class _StoresScreenState extends ConsumerState<StoresScreen> {
  String? _warehouseId;
  String? _toWarehouseId;
  String? _itemId;
  String _mode = 'ISSUE';
  final _quantity = TextEditingController();
  final _unitCost = TextEditingController();
  final _reason = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _quantity.dispose();
    _unitCost.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _save({required bool sendNow}) async {
    final l10n = AppLocalizations.of(context)!;
    if (_warehouseId == null || _itemId == null || _quantity.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.fieldRequired)));
      return;
    }
    setState(() => _busy = true);

    final String operation;
    final Map<String, dynamic> vars;
    switch (_mode) {
      case 'RECEIVE':
        operation = 'RECEIVE_STOCK';
        vars = {
          'warehouseId': _warehouseId,
          'itemId': _itemId,
          'quantity': _quantity.text.trim(),
          'unitCost': _unitCost.text.trim(),
        };
      case 'TRANSFER':
        operation = 'TRANSFER_STOCK';
        vars = {
          'fromWarehouseId': _warehouseId,
          'toWarehouseId': _toWarehouseId,
          'itemId': _itemId,
          'quantity': _quantity.text.trim(),
        };
      case 'ADJUST':
        operation = 'ADJUST_STOCK';
        vars = {
          'warehouseId': _warehouseId,
          'itemId': _itemId,
          'quantityDelta': _quantity.text.trim(),
          'unitCost': _unitCost.text.trim().isEmpty ? null : _unitCost.text.trim(),
          'reason': _reason.text.trim(),
        };
      default:
        operation = 'ISSUE_STOCK';
        vars = {
          'warehouseId': _warehouseId,
          'itemId': _itemId,
          'quantity': _quantity.text.trim(),
        };
    }

    await ref.read(outboxServiceProvider).enqueue(operation: operation, variables: vars);

    if (sendNow) {
      try {
        await ref.read(syncServiceProvider).processOutbox();
      } catch (_) {
        // stays pending
      }
      if (_warehouseId != null) ref.invalidate(balancesProvider(_warehouseId!));
    }

    if (!mounted) return;
    setState(() {
      _busy = false;
      _quantity.clear();
      _unitCost.clear();
      _reason.clear();
    });
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(l10n.stockSaved)));
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final catalog = ref.watch(catalogProvider);
    final outbox = ref.watch(outboxWatchProvider).value ?? const [];
    final stockDrafts = outbox.where((e) => e.operation.endsWith('_STOCK')).toList();

    ref.listen(catalogProvider, (_, next) {
      next.whenData((d) {
        final warehouses = (d['warehouses'] as List).cast<Map<String, dynamic>>();
        final items = (d['stockItems'] as List).cast<Map<String, dynamic>>();
        if (_warehouseId == null && warehouses.isNotEmpty) {
          setState(() => _warehouseId = warehouses.first['id'] as String);
        }
        if (_itemId == null && items.isNotEmpty) {
          setState(() => _itemId = items.first['id'] as String);
        }
      });
    });

    return Scaffold(
      appBar: AppBar(title: Text(l10n.stores)),
      body: catalog.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => RetryView(
          message: '$e',
          onRetry: () => ref.invalidate(catalogProvider),
        ),
        data: (d) {
          final warehouses = (d['warehouses'] as List).cast<Map<String, dynamic>>();
          final items = (d['stockItems'] as List).cast<Map<String, dynamic>>();
          final balances = _warehouseId == null
              ? null
              : ref.watch(balancesProvider(_warehouseId!));

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              DropdownButtonFormField<String>(
                initialValue: _warehouseId,
                decoration: const InputDecoration(labelText: 'Warehouse'),
                items: [
                  for (final w in warehouses)
                    DropdownMenuItem(value: w['id'] as String, child: Text(w['name'] as String)),
                ],
                onChanged: (v) => setState(() => _warehouseId = v),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _itemId,
                decoration: const InputDecoration(labelText: 'Item'),
                items: [
                  for (final i in items)
                    DropdownMenuItem(
                      value: i['id'] as String,
                      child: Text('${i['sku']} · ${i['name']}'),
                    ),
                ],
                onChanged: (v) => setState(() => _itemId = v),
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: [
                  ButtonSegment(value: 'ISSUE', label: Text(l10n.issueStock)),
                  ButtonSegment(value: 'RECEIVE', label: Text(l10n.receiveStock)),
                  ButtonSegment(value: 'TRANSFER', label: Text(l10n.transferStock)),
                  ButtonSegment(value: 'ADJUST', label: Text(l10n.adjustStock)),
                ],
                selected: {_mode},
                onSelectionChanged: (v) => setState(() => _mode = v.first),
              ),
              const SizedBox(height: 12),
              if (_mode == 'TRANSFER')
                DropdownButtonFormField<String>(
                  initialValue: _toWarehouseId,
                  decoration: InputDecoration(labelText: l10n.toWarehouse),
                  items: [
                    for (final w in warehouses)
                      DropdownMenuItem(value: w['id'] as String, child: Text(w['name'] as String)),
                  ],
                  onChanged: (v) => setState(() => _toWarehouseId = v),
                ),
              TextField(
                controller: _quantity,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(
                  labelText: _mode == 'ADJUST'
                      ? '${l10n.quantityLabel} (+/-)'
                      : l10n.quantityLabel,
                ),
              ),
              if (_mode == 'RECEIVE' || _mode == 'ADJUST')
                TextField(
                  controller: _unitCost,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: l10n.unitCostLabel),
                ),
              if (_mode == 'ADJUST')
                TextField(
                  controller: _reason,
                  decoration: InputDecoration(labelText: l10n.reasonLabel),
                ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : () => _save(sendNow: true),
                child: Text(l10n.sendNow),
              ),
              const SizedBox(height: 8),
              OutlinedButton(
                onPressed: _busy ? null : () => _save(sendNow: false),
                child: Text(l10n.saveForLater),
              ),
              const SizedBox(height: 24),
              if (stockDrafts.isNotEmpty) ...[
                Text(l10n.pendingConfirmation, style: Theme.of(context).textTheme.titleMedium),
                for (final e in stockDrafts)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    leading: Icon(
                      e.status == 'FAILED' ? Icons.error_outline : Icons.hourglass_top,
                      color: e.status == 'FAILED' ? Colors.red : Colors.orange,
                    ),
                    title: Text(e.operation),
                    subtitle: Text(e.lastError ?? e.status),
                  ),
                const Divider(),
              ],
              Text(l10n.availableStock, style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 8),
              if (balances == null)
                const Text('Choose a warehouse')
              else
                balances.when(
                  loading: () => const Center(child: CircularProgressIndicator()),
                  error: (e, _) => RetryView(
                    message: '$e',
                    onRetry: () => ref.invalidate(balancesProvider(_warehouseId!)),
                  ),
                  data: (rows) => rows.isEmpty
                      ? const Text('Nothing in stock')
                      : Column(
                          children: [
                            for (final b in rows)
                              ListTile(
                                dense: true,
                                contentPadding: EdgeInsets.zero,
                                title: Text('${(b['item'] as Map)['sku']} · ${(b['item'] as Map)['name']}'),
                                subtitle: Text('${(b['item'] as Map)['baseUom'] ?? ''}'),
                                trailing: Text('${b['quantity']}'),
                              ),
                          ],
                        ),
                ),
            ],
          );
        },
      ),
    );
  }
}
