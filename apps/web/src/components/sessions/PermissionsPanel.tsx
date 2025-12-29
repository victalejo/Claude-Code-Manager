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
          <h3 className="text-lg font-semibold">Tool Permissions</h3>
          <p className="text-sm text-muted-foreground">
            Configure which tools Claude can use and their usage limits
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={handleResetUsage}
            className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-accent"
          >
            <RefreshCw className="h-4 w-4" />
            Reset Usage
          </button>
          <button
            onClick={handleSave}
            disabled={changes.size === 0 || saving}
            className="flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : `Save ${changes.size > 0 ? `(${changes.size})` : ''}`}
          </button>
        </div>
      </div>

      {/* Permissions Table */}
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full">
          <thead className="bg-muted/50">
            <tr>
              <th className="px-4 py-3 text-left text-sm font-medium">Tool</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Allowed</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Requires Approval</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Max Usage</th>
              <th className="px-4 py-3 text-center text-sm font-medium">Current Usage</th>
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
                      placeholder="Unlimited"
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
        <h4 className="mb-2 text-sm font-medium">Legend:</h4>
        <ul className="space-y-1 text-sm text-muted-foreground">
          <li>
            <strong>Allowed:</strong> Tool can be used by Claude
          </li>
          <li>
            <strong>Requires Approval:</strong> Each usage needs user approval (Plan Mode)
          </li>
          <li>
            <strong>Max Usage:</strong> Maximum number of times the tool can be used (empty = unlimited)
          </li>
          <li>
            <strong>Current Usage:</strong> Number of times the tool has been used in this session
          </li>
        </ul>
      </div>
    </div>
  );
}
