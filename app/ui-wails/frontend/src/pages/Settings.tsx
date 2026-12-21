import React, { useState, useEffect } from 'react';
import {
  FolderIcon,
  CheckCircleIcon,
  XCircleIcon,
  Cog6ToothIcon,
  ArrowPathIcon,
  ArrowDownTrayIcon,
  InformationCircleIcon,
  RocketLaunchIcon,
  CommandLineIcon,
} from '@heroicons/react/24/outline';
import {
  GetConfig,
  SaveConfig,
  SelectScreenshotDirectory,
  SelectLogsDirectory,
  GetDefaultScreenshotDir,
  GetDefaultLogsDir,
  ValidateQuestToken,
  TestConnection,
  CheckForUpdates,
  GetUpdateStatus,
  GetAvailableUpdate,
  SetAutoUpdateCheck,
  OpenReleaseURL,
  DownloadUpdate,
} from '../../wailsjs/go/main/App';
import { cn } from '../utils';
import type { Config, UpdateInfo, UpdateStatus } from '../types';
import { Button, Input, Badge, Card } from '../components/ui';
import { EventsOn } from '../../wailsjs/runtime/runtime';
import { ReleaseNotesDialog } from '../features/release-notes/ReleaseNotesDialog';

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="glass-card glass-card-static p-6 rounded-xl">
      <div className="flex items-center gap-3 mb-5">
        <div className="text-primary-purple">{icon}</div>
        <h2 className="text-lg font-semibold text-text-primary">{title}</h2>
      </div>
      <div className="space-y-5">{children}</div>
    </div>
  );
}

export function Settings() {
  const [config, setConfig] = useState<Config | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isValidatingToken, setIsValidatingToken] = useState(false);
  const [tokenValidation, setTokenValidation] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [connectionTest, setConnectionTest] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);

  useEffect(() => {
    loadConfig();
    loadUpdateStatus();

    const cleanupFunctions = [
      EventsOn('update:available', (info: UpdateInfo) => {
        setUpdateInfo(info);
        setUpdateMessage({ type: 'info', text: `Доступна версия ${info.version}` });
        loadUpdateStatus();
      }),
      EventsOn('update:ready', () => {
        setUpdateMessage({ type: 'success', text: 'Обновление готово. Перезапустите приложение.' });
        loadUpdateStatus();
      }),
      EventsOn('update:error', (error: string) => {
        setUpdateMessage({ type: 'error', text: error });
        loadUpdateStatus();
      }),
    ];

    return () => { cleanupFunctions.forEach(cleanup => cleanup()); };
  }, []);

  const loadConfig = async () => {
    try {
      const cfg = await GetConfig();
      setConfig(cfg as Config);

    } catch (err) {
      console.error('Failed to load config:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadUpdateStatus = async () => {
    try {
      const status = await GetUpdateStatus();
      setUpdateStatus(status as UpdateStatus);
      setUpdateInfo(status?.updateAvailable ? await GetAvailableUpdate() as UpdateInfo | null : null);
    } catch (err) {
      setUpdateMessage({ type: 'error', text: String(err) });
    }
  };

  const handleSave = async () => {
    if (!config) return;
    setIsSaving(true);
    setSaveMessage(null);
    try {
      await SaveConfig(config as any);
      setSaveMessage({ type: 'success', text: 'Настройки сохранены' });
      setTimeout(() => setSaveMessage(null), 3000);
    } catch (err) {
      setSaveMessage({ type: 'error', text: String(err) });
      try { setConfig(await GetConfig() as Config); } catch { /* keep editable settings */ }
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectScreenshotDir = async () => {
    try {
      const dir = await SelectScreenshotDirectory();
      if (dir && config) setConfig({ ...config, screenshotDir: dir });
    } catch (err) { console.error(err); }
  };

  const handleSelectLogsDir = async () => {
    try {
      const dir = await SelectLogsDirectory();
      if (dir && config) setConfig({ ...config, logsDir: dir });
    } catch (err) { console.error(err); }
  };

  const handleAutoDetectScreenshotDir = async () => {
    try {
      const dir = await GetDefaultScreenshotDir();
      if (dir && config) setConfig({ ...config, screenshotDir: dir });
    } catch (err) { console.error(err); }
  };

  const handleAutoDetectLogsDir = async () => {
    try {
      const dir = await GetDefaultLogsDir();
      if (dir && config) setConfig({ ...config, logsDir: dir });
    } catch (err) { console.error(err); }
  };

  const handleValidateToken = async () => {
    setIsValidatingToken(true);
    setTokenValidation(null);
    try {
      await ValidateQuestToken();
      setTokenValidation({ type: 'success', text: 'Токен действителен' });
    } catch (err) {
      setTokenValidation({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsValidatingToken(false);
    }
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setConnectionTest(null);
    try {
      await TestConnection();
      setConnectionTest({ type: 'success', text: 'Сервер группы подключён' });
    } catch (err) {
      setConnectionTest({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleCheckForUpdates = async () => {
    setIsCheckingUpdate(true);
    setUpdateMessage(null);
    try {
      const update = await CheckForUpdates();
      if (update && update.version) {
        setUpdateInfo(update as UpdateInfo);
        setUpdateMessage({ type: 'info', text: `Доступна версия ${update.version}` });
      } else {
        setUpdateInfo(null);
        setUpdateMessage({ type: 'success', text: 'Установлена последняя версия' });
        setTimeout(() => setUpdateMessage(null), 3000);
      }
      await loadUpdateStatus();
    } catch (err) {
      setUpdateMessage({ type: 'error', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleAutoCheckToggle = async (enabled: boolean) => {
    if (!config) return;
    try {
      await SetAutoUpdateCheck(enabled);
      setConfig({ ...config, updateSettings: { ...config.updateSettings, enableAutoCheck: enabled } });
    } catch (err) { setUpdateMessage({ type: 'error', text: String(err) }); }
  };

  const handleRerunWizard = async () => {
    if (!config) return;
    try {
      await SaveConfig({ ...config, setupComplete: false } as any);
      window.location.href = '/';
    } catch (err) { console.error(err); }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  // Auto-save after config changes (debounced)
  const [initialLoad, setInitialLoad] = useState(true);
  useEffect(() => {
    if (!config || initialLoad) {
      if (config) setInitialLoad(false);
      return;
    }
    const timer = setTimeout(() => {
      handleSave();
    }, 1000);
    return () => clearTimeout(timer);
  }, [config]);

  if (isLoading || !config) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="text-text-secondary">Загрузка…</div>
      </div>
    );
  }

  return (
    <div className="min-h-full p-8 animate-fade-in-up">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-4xl font-bold gradient-text mb-2">Настройки</h1>
          <p className="text-text-secondary">Настройка приложения Tarkov Squad Mapper</p>
        </div>
        <div className="flex items-center gap-3">
          {saveMessage && (
            <Badge variant={saveMessage.type === 'success' ? 'success' : 'error'} glow pulse>
              {saveMessage.type === 'success' ? <CheckCircleIcon className="w-4 h-4 mr-1" /> : <XCircleIcon className="w-4 h-4 mr-1" />}
              {saveMessage.text}
            </Badge>
          )}
          <Button onClick={handleSave} disabled={isSaving} loading={isSaving} size="sm" className="bg-neon-green hover:bg-neon-green/90 hover:shadow-glow-green">
            {isSaving ? 'Сохранение…' : 'Сохранить'}
          </Button>
          <Button onClick={handleRerunWizard} variant="ghost" icon={<RocketLaunchIcon className="w-4 h-4" />} size="sm">
            Мастер настройки
          </Button>
        </div>
      </div>

      <div className="space-y-6 max-w-4xl">

        {/* Connection */}
        <Section title="Подключение" icon={<Cog6ToothIcon className="w-5 h-5" />}>
          <p className="text-text-secondary text-sm">Состояние подключения к собственному серверу группы. Вход и управление группой доступны в разделе «Группа».</p>

          <label className="flex items-center cursor-pointer group">
            <input
              type="checkbox"
              checked={config.autoConnect}
              onChange={(e) => setConfig({ ...config, autoConnect: e.target.checked })}
              className="w-4 h-4 text-primary-purple bg-bg-card border-border-color rounded focus:ring-2 focus:ring-primary-purple/50"
            />
            <span className="ml-3 text-text-secondary group-hover:text-text-primary transition-colors">
              Запускать отслеживание при открытии приложения
            </span>
          </label>

          <div className="flex items-center gap-3">
            <Button onClick={handleTestConnection} disabled={isTestingConnection} loading={isTestingConnection} variant="secondary" size="sm">
              {isTestingConnection ? 'Проверка...' : 'Проверить сервер группы'}
            </Button>
            {connectionTest && (
              <Badge variant={connectionTest.type === 'success' ? 'success' : 'error'} glow>
                {connectionTest.type === 'success' ? <CheckCircleIcon className="w-4 h-4 mr-1" /> : <XCircleIcon className="w-4 h-4 mr-1" />}
                {connectionTest.text}
              </Badge>
            )}
          </div>
        </Section>

        <Section title="Горячие клавиши" icon={<CommandLineIcon className="w-5 h-5" />}>
          <p className="text-sm text-text-secondary">Глобальные сочетания для Windows. Изменения применяются сразу после сохранения.</p>
          {([
            ['mapHotkey', 'Меню оверлея'],
            ['minimapHotkey', 'Показать / скрыть мини-карту'],
          ] as const).map(([field, label]) => (
            <div key={field}>
              <label htmlFor={field} className="block text-sm font-medium text-text-secondary mb-2">{label}</label>
              <select id={field} value={config[field] || (field === 'mapHotkey' ? 'Alt+X' : 'Alt+M')}
                onChange={(e) => setConfig({ ...config, [field]: e.target.value })}
                className="glass-input w-full px-4 py-2">
                {['Alt+X', 'Alt+M', 'Ctrl+Alt+X', 'Ctrl+Alt+M', 'Ctrl+Shift+M', 'Alt+F8'].map(key => (
                  <option key={key} value={key} disabled={key === config[field === 'mapHotkey' ? 'minimapHotkey' : 'mapHotkey']}>{key}</option>
                ))}
              </select>
            </div>
          ))}
          <p className="text-xs text-text-muted">Если сочетание занято другой программой, прежние клавиши останутся активными.</p>
        </Section>

        {/* Directories */}
        <Section title="Папки" icon={<FolderIcon className="w-5 h-5" />}>
          <div>
            <label className="block text-sm font-medium text-text-secondary mb-2">
              Папка скриншотов <span className="text-error ml-1">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={config.screenshotDir || ''}
                onChange={(e) => setConfig({ ...config, screenshotDir: e.target.value })}
                placeholder="Путь к папке скриншотов игры"
                className="glass-input flex-1 px-4 py-2"
              />
              <Button onClick={handleSelectScreenshotDir} variant="ghost" icon={<FolderIcon className="w-4 h-4" />} size="sm">Обзор</Button>
              <Button onClick={handleAutoDetectScreenshotDir} variant="secondary" size="sm">Определить автоматически</Button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-text-secondary mb-2">
              Папка журналов <span className="text-error ml-1">*</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={config.logsDir || ''}
                onChange={(e) => setConfig({ ...config, logsDir: e.target.value })}
                placeholder="Путь к папке журналов игры"
                className="glass-input flex-1 px-4 py-2"
              />
              <Button onClick={handleSelectLogsDir} variant="ghost" icon={<FolderIcon className="w-4 h-4" />} size="sm">Обзор</Button>
              <Button onClick={handleAutoDetectLogsDir} variant="secondary" size="sm">Определить автоматически</Button>
            </div>
            <p className="text-xs text-text-muted mt-1">Необходимо для определения карты и отслеживания заданий.</p>
          </div>

          <p className="text-xs text-text-muted">Старые скриншоты не используются для определения текущего положения.</p>
        </Section>

        {/* Quest Tracking */}
        <Section title="Отслеживание заданий" icon={<CheckCircleIcon className="w-5 h-5" />}>
          <label className="flex items-center cursor-pointer group">
            <input
              type="checkbox"
              checked={config.enableQuestTracking}
              onChange={(e) => setConfig({ ...config, enableQuestTracking: e.target.checked })}
              className="w-4 h-4 text-primary-purple bg-bg-card border-border-color rounded focus:ring-2 focus:ring-primary-purple/50"
            />
            <span className="ml-3 text-text-secondary group-hover:text-text-primary transition-colors">
              Синхронизировать прогресс заданий с TarkovTracker
            </span>
          </label>

          {config.enableQuestTracking && (
            <>
              <Input
                label="TarkovTracker URL"
                type="text"
                value={config.tarkovTrackerUrl || ''}
                onChange={(e) => setConfig({ ...config, tarkovTrackerUrl: e.target.value })}
                placeholder="https://tarkovtracker.org/api/v2"
              />
              <div className="space-y-3">
                <Input
                  label="Токен API"
                  type="password"
                  value={config.tarkovTrackerToken || ''}
                  onChange={(e) => setConfig({ ...config, tarkovTrackerToken: e.target.value })}
                  placeholder="Токен API TarkovTracker"
                  helperText={<>Получите токен на <a href="https://tarkovtracker.org/api" target="_blank" rel="noopener noreferrer" className="text-primary-purple hover:text-light-purple">TarkovTracker API</a></>}
                />
                <div className="flex items-center gap-3">
                  <Button onClick={handleValidateToken} disabled={!config.tarkovTrackerToken || isValidatingToken} loading={isValidatingToken} variant="secondary" size="sm">
                    Проверить токен
                  </Button>
                  {tokenValidation && (
                    <Badge variant={tokenValidation.type === 'success' ? 'success' : 'error'} glow>
                      {tokenValidation.type === 'success' ? <CheckCircleIcon className="w-4 h-4 mr-1" /> : <XCircleIcon className="w-4 h-4 mr-1" />}
                      {tokenValidation.text}
                    </Badge>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-2">Режим игры</label>
                <select
                  value={config.tarkovTrackerGameMode || 'pvp'}
                  onChange={(e) => setConfig({ ...config, tarkovTrackerGameMode: e.target.value })}
                  className="glass-input w-full px-4 py-2"
                >
                  <option value="pvp">PVP</option>
                  <option value="pve">PVE</option>
                </select>
              </div>
            </>
          )}
        </Section>

        {/* Advanced */}
        <Section title="Дополнительно" icon={<Cog6ToothIcon className="w-5 h-5" />}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="Интервал обновления позиции (мс)"
              type="text"
              value={config.positionUpdateThrottleMs}
              onChange={(e) => setConfig({ ...config, positionUpdateThrottleMs: parseInt(e.target.value) || 1000 })}
            />
            <Input
              label="Задержка обработки скриншота (мс)"
              type="text"
              value={config.monitorOptions.debounceTimeMs}
              onChange={(e) => setConfig({ ...config, monitorOptions: { ...config.monitorOptions, debounceTimeMs: parseInt(e.target.value) || 500 } })}
            />
            <Input
              label="Интервал переподключения (мс)"
              type="text"
              value={config.reconnectOptions.reconnectIntervalMs}
              onChange={(e) => setConfig({ ...config, reconnectOptions: { ...config.reconnectOptions, reconnectIntervalMs: parseInt(e.target.value) || 5000 } })}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Максимум попыток переподключения"
              type="text"
              value={config.reconnectOptions.maxReconnectAttempts}
              onChange={(e) => setConfig({ ...config, reconnectOptions: { ...config.reconnectOptions, maxReconnectAttempts: parseInt(e.target.value) || 10 } })}
            />
          </div>

          <label className="flex items-center cursor-pointer group">
            <input
              type="checkbox"
              checked={config.debugLogging}
              onChange={(e) => setConfig({ ...config, debugLogging: e.target.checked })}
              className="w-4 h-4 text-primary-purple bg-bg-card border-border-color rounded focus:ring-2 focus:ring-primary-purple/50"
            />
            <span className="ml-3 text-text-secondary group-hover:text-text-primary transition-colors">
              Включить подробный журнал
            </span>
          </label>
        </Section>

        {/* Updates */}
        <Section title="Обновления" icon={<ArrowDownTrayIcon className="w-5 h-5" />}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-text-secondary">Описание установленной версии.</p>
            <Button onClick={() => setReleaseNotesOpen(true)} variant="secondary" className="min-h-11 text-text-primary">
              Описание версии
            </Button>
          </div>
          {updateMessage && (
            <Badge variant={updateMessage.type === 'success' ? 'success' : updateMessage.type === 'error' ? 'error' : 'default'} glow>
              {updateMessage.type === 'success' ? <CheckCircleIcon className="w-4 h-4 mr-1" /> : updateMessage.type === 'error' ? <XCircleIcon className="w-4 h-4 mr-1" /> : <InformationCircleIcon className="w-4 h-4 mr-1" />}
              {updateMessage.text}
            </Badge>
          )}

          <div className="flex items-center justify-between">
            <div>
              <span className="text-text-muted text-sm">Текущая версия: </span>
              <span className="text-text-primary font-mono">v{updateStatus?.currentVersion || 'Загрузка…'}</span>
            </div>
            <Button onClick={handleCheckForUpdates} disabled={isCheckingUpdate} loading={isCheckingUpdate} variant="secondary" icon={<ArrowPathIcon className="w-4 h-4" />} size="sm">
              Проверить обновления
            </Button>
          </div>

          {updateStatus?.latestVersion && <p className="text-sm text-text-secondary">Версия на сервере: v{updateStatus.latestVersion}</p>}
          {updateStatus?.lastChecked && <p className="text-xs text-text-muted">Последняя проверка: {formatDate(updateStatus.lastChecked)}</p>}

          {updateInfo && updateStatus?.updateAvailable && (
            <div className="p-4 rounded-lg border border-primary-purple/30 bg-primary-purple/5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-text-primary">Доступна версия {updateInfo.version}</span>
                <Button disabled={updateStatus.downloading || updateStatus.installing} onClick={async () => { try { await DownloadUpdate(updateInfo.version); } catch (err) { setUpdateMessage({ type: 'error', text: String(err) }); } await loadUpdateStatus(); }} variant="secondary" size="sm">Скачать и установить</Button>
                  <Button onClick={() => OpenReleaseURL()} variant="ghost" size="sm">Открыть выпуск</Button>
              </div>
              {updateStatus?.downloading && (
                <div className="w-full bg-bg-dark rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-primary-purple to-electric-purple transition-all" style={{ width: `${updateStatus.downloadProgress}%` }} />
                </div>
              )}
            </div>
          )}

          <div className="flex items-center gap-6">
            <label className="flex items-center cursor-pointer group">
              <input
                type="checkbox"
                checked={config.updateSettings.enableAutoCheck}
                onChange={(e) => handleAutoCheckToggle(e.target.checked)}
                className="w-4 h-4 text-primary-purple bg-bg-card border-border-color rounded focus:ring-2 focus:ring-primary-purple/50"
              />
              <span className="ml-3 text-text-secondary group-hover:text-text-primary transition-colors text-sm">
                Проверять при запуске
              </span>
            </label>
          </div>

        </Section>
      </div>

      <ReleaseNotesDialog open={releaseNotesOpen} onClose={() => setReleaseNotesOpen(false)} />
    </div>
  );
}
