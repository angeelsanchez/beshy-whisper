'use client';

import { useNotifications } from '@/hooks/useNotifications';

export const NotificationTest = () => {
  const { permission, requestPermission, showNotification, settings } = useNotifications();

  const handleTestNotification = (): void => {
    showNotification('Prueba de notificación', 'Las notificaciones funcionan correctamente', '/');
  };

  const handleRequestPermission = async () => {
    await requestPermission();
  };

  if (permission === 'denied') {
    return (
      <div className="p-4 bg-danger/10 border border-danger/40 rounded-lg">
        <h3 className="text-lg font-semibold text-danger mb-2">Notificaciones Bloqueadas</h3>
        <p className="text-danger mb-3">
          Las notificaciones están bloqueadas en tu navegador. 
          Necesitas habilitarlas manualmente en la configuración del navegador.
        </p>
        <button
          onClick={handleRequestPermission}
          className="bg-danger-solid text-white px-4 py-2 rounded hover:bg-danger-solid"
        >
          Solicitar Permiso Nuevamente
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
      <h3 className="text-lg font-semibold text-blue-800 mb-2">Prueba de Notificaciones</h3>
      
      <div className="space-y-3">
        <div>
          <p className="text-blue-700">
            <strong>Estado:</strong> {permission === 'granted' ? '✅ Habilitadas' : '❌ No habilitadas'}
          </p>
        </div>

        {permission !== 'granted' && (
          <button
            onClick={handleRequestPermission}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          >
            Habilitar Notificaciones
          </button>
        )}

        {permission === 'granted' && (
          <div className="space-y-3">
            <button
              onClick={handleTestNotification}
              className="bg-success-solid text-white px-4 py-2 rounded hover:bg-success-solid"
            >
              Probar Notificación
            </button>

            <div className="text-sm text-blue-700">
              <p><strong>Configuración actual:</strong></p>
              <p>• Matutina: {settings.morningTime}</p>
              <p>• Nocturna: {settings.nightTime}</p>
              <p>• Habilitadas: {settings.enabled ? 'Sí' : 'No'}</p>
            </div>

            <div className="text-xs text-ink/70">
              <p>💡 Abre la consola del navegador para ver logs detallados</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}; 