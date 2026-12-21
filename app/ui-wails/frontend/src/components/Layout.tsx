import React, { useState, useEffect } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  HomeIcon,
  Cog6ToothIcon,
  DocumentTextIcon,
  UserGroupIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';
import { useApp } from '../context/AppContext';
import { cn } from '../utils';
import { StatusIndicator, ParticleBackground } from './ui';
import { TitleBar } from './TitleBar';
import { PartyNotifications } from './PartyNotifications';
import KnightLogo from '../assets/images/knight-mark.png';
import { GetVersion, GetCentralPartyStatus } from '../../wailsjs/go/main/App';
import { EventsOn } from '../../wailsjs/runtime/runtime';
import { Badge } from './ui';

const navigation = [
  { name: 'Главная', href: '/', icon: HomeIcon },
  { name: 'Группа', href: '/party', icon: UserGroupIcon },
  { name: 'Настройки', href: '/settings', icon: Cog6ToothIcon },
  { name: 'Журнал', href: '/logs', icon: DocumentTextIcon },
];

export function Layout() {
  const { updateInfo, updateStatus, openUpdateModal } = useApp();
  const [partyConnected, setPartyConnected] = useState(false);
  const [version, setVersion] = useState('');
  const channel = /-beta(?:\.|$)/.test(version.split('+')[0]) ? 'beta' : 'stable';

  useEffect(() => {
    GetVersion().then(v => setVersion(v)).catch(() => setVersion(''));
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => { GetCentralPartyStatus().then(s => { if (active) setPartyConnected(Boolean(s.connected && s.registered)); }).catch(() => { if (active) setPartyConnected(false); }); };
    refresh();
    const timer = setInterval(refresh, 3000);
    const cleanups = ['centralParty:connected', 'centralParty:registered', 'centralParty:disconnected'].map(event => EventsOn(event, refresh));
    return () => { active = false; clearInterval(timer); cleanups.forEach(cleanup => cleanup()); };
  }, []);

  return (
    <div className="flex flex-col h-full bg-bg-dark relative p-0">
      <div className="flex flex-col h-full bg-bg-dark relative overflow-hidden rounded-xl" style={{ boxShadow: '0 0 8px 2px rgba(12, 14, 20, 0.95)' }}>
      {/* Particle Background */}
      <ParticleBackground />

      {/* Title Bar */}
      <TitleBar />

      {/* Main Layout: Sidebar + Content */}
      <div className="flex flex-1 overflow-hidden relative z-10">
        {/* Sidebar */}
        <div className="flex flex-col h-full w-64 relative z-10 rounded-bl-xl overflow-hidden">
        {/* Glass effect background */}
        <div className="absolute inset-0 bg-bg-card/90 backdrop-blur-xl border-r border-border-color/30 rounded-bl-xl" />

        {/* Gradient border on right edge */}
        <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-primary-purple/50 to-transparent" />

        {/* Content */}
        <div className="relative flex flex-col h-full">
          {/* Logo/Title */}
          <div className="flex items-center gap-3 h-16 px-6 border-b border-border-color/30">
            <img src={KnightLogo} alt="Tarkov Squad Mapper" className="w-10 h-10 flex-shrink-0" />
            <div className="flex flex-col">
              <h1 className="text-base font-bold gradient-text leading-tight">Tarkov Squad Mapper</h1>
              <span className="text-xs text-text-muted leading-tight">На основе Tarkov Nexus</span>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-6 space-y-2">
            {navigation.map((item) => (
              <NavLink
                key={item.name}
                to={item.href}
                end={item.href === '/'}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center px-4 py-3 text-sm font-medium rounded-lg',
                    'transition-all duration-300 ease-out relative overflow-hidden',
                    isActive
                      ? 'bg-primary-purple/20 text-text-primary shadow-glow-sm'
                      : 'text-text-secondary hover:bg-bg-hover hover:text-text-primary'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active indicator gradient */}
                    {isActive && (
                      <div className="absolute inset-0 bg-gradient-to-r from-primary-purple/20 via-electric-purple/10 to-transparent" />
                    )}

                    {/* Icon */}
                    <item.icon
                      className={cn(
                        'w-5 h-5 mr-3 relative z-10 transition-all duration-300',
                        isActive
                          ? 'text-primary-purple'
                          : 'text-text-muted group-hover:text-primary-purple group-hover:scale-110'
                      )}
                    />

                    {/* Text */}
                    <span className="relative z-10">{item.name}</span>

                    {/* Animated underline on hover (for inactive items) */}
                    {!isActive && (
                      <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-gradient-to-r from-primary-purple to-electric-purple scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left" />
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          {updateStatus?.updateAvailable && updateInfo && (
            <div className="px-4 pb-3">
              <button type="button" onClick={openUpdateModal}
                className="flex w-full items-center gap-2 rounded-lg border border-primary-purple/50 bg-primary-purple/20 px-3 py-3 text-left text-sm font-semibold text-text-primary hover:bg-primary-purple/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-purple">
                <ArrowDownTrayIcon className="h-5 w-5 shrink-0" />
                <span>Обновление доступно · v{updateInfo.version}</span>
              </button>
            </div>
          )}
          {/* Status indicator */}
          <div className="px-4 py-4 border-t border-border-color/30">
            <div className="glass-card glass-card-static p-3">
              <StatusIndicator
                status={partyConnected ? 'success' : 'offline'}
                label={partyConnected ? 'Сервер группы подключён' : 'Сервер группы отключён'}
                size="md"
                pulse={partyConnected}
                glow={partyConnected}
              />
            </div>
          </div>

          {/* Version */}
          <div className="px-6 py-3 text-xs text-text-muted border-t border-border-color/20">
            <div className="flex items-center justify-between">
              <span>Версия</span>
              <span className="flex items-center gap-1.5">
                <span className="font-mono text-text-secondary">{version === '0.0.0-dev' ? 'DEV' : `v${version || '...'}`}</span>
                <Badge variant={channel === 'beta' ? 'warning' : 'success'} className="!text-[8px] !leading-none !px-1.5 !py-1 !rounded-md !font-semibold tracking-wide">
                  {channel === 'beta' ? 'BETA' : 'STABLE'}
                </Badge>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto relative z-10 custom-scrollbar rounded-br-xl">
        <Outlet />
      </div>
    </div>

    {/* Global party notifications */}
    <PartyNotifications />
    </div>
  </div>
  );
}
