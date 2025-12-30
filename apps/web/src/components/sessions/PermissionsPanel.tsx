'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { Check, X, RefreshCw, Save } from 'lucide-react';
import type { Permission } from '@claude-manager/shared';

interface PermissionsPanelProps {
  sessionId: string;
}

export function PermissionsPanel({ sessionId }: PermissionsPanelProps) {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changes, setChanges] = useState<Map<string, Partial<Permission>>>(new Map());

  useEffect(() => {
    loadPermissions();
  }, [sessionId]);

  const loadPermissions = async () => {
    setLoading(true);
    try {
      const response = await api.getSessionPermissions(sessionId);
      if (response.success) {
        setPermissions(response.data.permissions);
      }
    } catch (error) {
      console.error('Error loading permissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (toolName: string, field: keyof Permission, value: any) => {
    const current = changes.get(toolName) || {};
    setChanges(new Map(changes.set(toolName, { ...current, [field]: value })));
  };

  const handleSave = async () => {
    if (changes.size === 0) return;

    setSaving(true);
    try {
      const updates = Array.from(changes.entries()).map(([toolName, updates]) => ({
        toolName,
        ...updates,
      }));

      await api.bulkUpdatePermissions(sessionId, updates);
      await loadPermissions();
      setChanges(new Map());
    } catch (error) {
      console.error('Error saving permissions:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleResetUsage = async () => {
    try {
      await api.resetPermissionUsage(sessionId);
      await loadPermissions();
    } catch (error) {
      console.error('Error resetting usage:', error);
    }
  };

  const getEffectiveValue = (perm: Permission, field: keyof Permission) => {
    const change = changes.get(perm.toolName);
    return change && field in change ? change[field] : perm[field];
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Permisos de Herramientas</h3>
          <p className="text-sm text-muted-foreground">
            Configura qué herramientas puede usar Claude y sus límites
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleResetUsage}
            className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
          >
            <RefreshCw className="h-4 w-4" />
            Reiniciar Uso
          </button>
          <button
            onClick={handleSave}
            disabled={changes.size === 0 || saving}
            className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : `Guardar ${changes.size > 0 ? `(${changes.size})` : ''}`}
          </button>
        </div>
      </div>

      {/* Permissions Table */}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium">Herramienta</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Permitido</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Requiere Aprobación</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Uso Máximo</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Uso Actual</th>
            </tr>
          </thead>
          <tbody>
            {permissions.map((perm) => {
              const allowed = getEffectiveValue(perm, 'allowed') as boolean;
              const requiresApproval = getEffectiveValue(perm, 'requiresApproval') as boolean;
              const maxUsage = getEffectiveValue(perm, 'maxUsage') as number | null;
              const hasChanges = changes.has(perm.toolName);

              return (
                <tr
                  key={perm.toolName}
                  className={`border-t border-border ${hasChanges ? 'bg-accent/10' : ''}`}
                >
                  <td className="px-4 py-3 font-mono text-sm">{perm.toolName}</td>

                  {/* Allowed Checkbox */}
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={allowed}
                      onChange={(e) =>
                        handleChange(perm.toolName, 'allowed', e.target.checked)
                      }
                      className="h-4 w-4 rounded border-gray-300"
                    />
                  </td>

                  {/* Requires Approval Checkbox */}
                  <td className="px-4 py-3 text-center">
                    <input
                      type="checkbox"
                      checked={requiresApproval}
                      onChange={(e) =>
                        handleChange(perm.toolName, 'requiresApproval', e.target.checked)
                      }
                      className="h-4 w-4 rounded border-gray-300"
                      disabled={!allowed}
                    />
                  </td>

                  {/* Max Usage Input */}
                  <td className="px-4 py-3 text-center">
                    <input
                      type="number"
                      value={maxUsage ?? ''}
                      onChange={(e) =>
                        handleChange(
                          perm.toolName,
                          'maxUsage',
                          e.target.value ? parseInt(e.target.value) : null
                        )
                      }
                      placeholder="Ilimitado"
                      className="w-24 rounded-md border border-input bg-background px-2 py-1 text-center text-sm"
                      disabled={!allowed}
                    />
                  </td>

                  {/* Current Usage Badge */}
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
                        maxUsage && perm.usageCount >= maxUsage
                          ? 'bg-destructive/10 text-destructive'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {perm.usageCount}
                      {maxUsage ? ` / ${maxUsage}` : ''}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="rounded-md border border-border bg-muted/30 p-4">
        <h4 className="mb-2 text-sm font-medium">Leyenda:</h4>
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>
            <strong>Permitido:</strong> La herramienta puede ser usada por Claude
          </li>
          <li>
            <strong>Requiere Aprobación:</strong> Cada uso necesita aprobación del usuario (Modo Plan)
          </li>
          <li>
            <strong>Uso Máximo:</strong> Número máximo de veces que se puede usar (vacío = ilimitado)
          </li>
          <li>
            <strong>Uso Actual:</strong> Número de veces que se ha usado en esta sesión
          </li>
        </ul>
      </div>
    </div>
  );
}
