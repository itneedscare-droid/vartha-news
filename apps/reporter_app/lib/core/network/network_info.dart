import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';

enum NetworkStatus {
  onlineWifi,
  onlineCellular,
  offline,
}

abstract class NetworkInfo {
  Future<bool> get isConnected;
  Stream<NetworkStatus> get onStatusChanged;
  NetworkStatus get currentStatus;
}

class NetworkInfoImpl implements NetworkInfo {
  final Connectivity connectivity;
  NetworkStatus _currentStatus = NetworkStatus.offline;

  NetworkInfoImpl({required this.connectivity}) {
    _init();
  }

  void _init() {
    connectivity.onConnectivityChanged.listen((results) {
      _currentStatus = _mapResultToStatus(results);
    });
  }

  NetworkStatus _mapResultToStatus(List<ConnectivityResult> results) {
    if (results.contains(ConnectivityResult.wifi)) {
      return NetworkStatus.onlineWifi;
    } else if (results.contains(ConnectivityResult.mobile)) {
      return NetworkStatus.onlineCellular;
    } else if (results.contains(ConnectivityResult.ethernet)) {
      return NetworkStatus.onlineWifi;
    }
    return NetworkStatus.offline;
  }

  @override
  Future<bool> get isConnected async {
    final results = await connectivity.checkConnectivity();
    _currentStatus = _mapResultToStatus(results);
    return _currentStatus != NetworkStatus.offline;
  }

  @override
  Stream<NetworkStatus> get onStatusChanged {
    return connectivity.onConnectivityChanged.map(_mapResultToStatus);
  }

  @override
  NetworkStatus get currentStatus => _currentStatus;
}
