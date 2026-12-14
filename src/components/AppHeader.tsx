import React, { useEffect, useRef } from 'react';
import {
  ArrowLeftRight,
  CalendarPlus,
  CalendarRange,
  ChevronDown,
  Film,
  Home,
  Images,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  Users,
} from 'lucide-react';
import type { MemberId, MemberProfile } from '../types/domain';
import type { CozyTab } from '../utils/hashRoute';
import type { EditorState } from './EntityFormModal';
import { MemberAvatar } from './MemberAvatar';

export type OpenHeaderMenu = 'add' | 'account' | null;

interface AppHeaderProps {
  tab: CozyTab;
  profiles: Record<MemberId, MemberProfile>;
  currentMember: MemberProfile;
  otherMemberId: MemberId;
  theme: 'light' | 'dark';
  isLocalDemo: boolean;
  openHeaderMenu: OpenHeaderMenu;
  onOpenHeaderMenuChange: React.Dispatch<React.SetStateAction<OpenHeaderMenu>>;
  quickAddTriggerRef: React.RefObject<HTMLButtonElement | null>;
  onNavigate: (next: CozyTab) => void;
  onOpenEditor: (editor: EditorState) => void;
  onOpenGlobalSearch: () => void;
  onToggleTheme: () => void;
  onSwitchMember: (id: MemberId) => void;
  onLogout: () => Promise<void>;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  tab,
  profiles,
  currentMember,
  otherMemberId,
  theme,
  isLocalDemo,
  openHeaderMenu,
  onOpenHeaderMenuChange,
  quickAddTriggerRef,
  onNavigate,
  onOpenEditor,
  onOpenGlobalSearch,
  onToggleTheme,
  onSwitchMember,
  onLogout,
}) => {
  const quickAddWrapRef = useRef<HTMLDivElement | null>(null);
  const quickAddMenuRef = useRef<HTMLDivElement | null>(null);
  const accountWrapRef = useRef<HTMLDivElement | null>(null);
  const accountTriggerRef = useRef<HTMLButtonElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  const quickAddOpen = openHeaderMenu === 'add';
  const accountMenuOpen = openHeaderMenu === 'account';
  const coupleLabel = `${profiles.kari.name} & ${profiles.emi.name}`;

  useEffect(() => {
    if (!openHeaderMenu) return;

    const activeMenuRef = openHeaderMenu === 'add' ? quickAddMenuRef : accountMenuRef;
    const activeWrapRef = openHeaderMenu === 'add' ? quickAddWrapRef : accountWrapRef;

    const rafId = window.requestAnimationFrame(() => {
      const firstItem = activeMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]');
      firstItem?.focus();
    });

    const handlePointerDown = (e: PointerEvent) => {
      if (activeWrapRef.current && !activeWrapRef.current.contains(e.target as Node)) {
        onOpenHeaderMenuChange(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [openHeaderMenu, onOpenHeaderMenuChange]);

  const handleMenuKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    menuRef: React.RefObject<HTMLDivElement | null>,
    triggerRef: React.RefObject<HTMLButtonElement | null>
  ) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []
    );
    if (items.length === 0) return;

    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onOpenHeaderMenuChange(null);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      triggerRef.current?.focus();
      onOpenHeaderMenuChange(null);
    }
  };

  const openQuickEditor = (nextEditor: EditorState) => {
    quickAddTriggerRef.current?.focus();
    onOpenHeaderMenuChange(null);
    onOpenEditor(nextEditor);
  };

  return (
    <header className="cozy-header">
      <div className="cozy-header-inner">
        <button
          type="button"
          className="brand-mark border-0 bg-transparent p-0 cursor-pointer min-w-0"
          onClick={() => onNavigate('home')}
          aria-label="Go to Home"
        >
          <img
            src="/logo-192.png"
            alt=""
            className="brand-logo"
            width={30}
            height={30}
          />
          <span>{profiles.kari.name}</span>
          <span className="brand-separator">+</span>
          <span>{profiles.emi.name}</span>
        </button>

        {/* 6 content tabs */}
        <nav className="cozy-nav" aria-label="Primary navigation">
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'home' ? 'active' : ''}`}
            aria-current={tab === 'home' ? 'page' : undefined}
            onClick={() => onNavigate('home')}
          >
            <Home size={14} aria-hidden="true" />
            Home
          </button>
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'timeline' ? 'active' : ''}`}
            aria-current={tab === 'timeline' ? 'page' : undefined}
            onClick={() => onNavigate('timeline')}
          >
            <CalendarRange size={14} aria-hidden="true" />
            Timeline
          </button>
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'photos' ? 'active' : ''}`}
            aria-current={tab === 'photos' ? 'page' : undefined}
            onClick={() => onNavigate('photos')}
          >
            <Images size={14} aria-hidden="true" />
            Photos
          </button>
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'places' ? 'active' : ''}`}
            aria-current={tab === 'places' ? 'page' : undefined}
            onClick={() => onNavigate('places')}
          >
            <MapPin size={14} aria-hidden="true" />
            Places
          </button>
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'movies' ? 'active' : ''}`}
            aria-current={tab === 'movies' ? 'page' : undefined}
            onClick={() => onNavigate('movies')}
          >
            <Film size={14} aria-hidden="true" />
            Movies
          </button>
          <button
            type="button"
            className={`cozy-nav-btn ${tab === 'reviews' ? 'active' : ''}`}
            aria-current={tab === 'reviews' ? 'page' : undefined}
            onClick={() => onNavigate('reviews')}
          >
            <Star size={14} aria-hidden="true" />
            Reviews
          </button>
        </nav>

        <div className="header-right">
          {/* Global + Add button */}
          <div className="quick-add-menu-wrap" ref={quickAddWrapRef}>
            <button
              ref={quickAddTriggerRef}
              type="button"
              className="header-add-btn"
              aria-expanded={quickAddOpen}
              aria-haspopup="menu"
              aria-controls={quickAddOpen ? 'quick-add-menu' : undefined}
              aria-keyshortcuts="n"
              aria-label="Quick add"
              title="Add anything (N)"
              onClick={() =>
                onOpenHeaderMenuChange((prev) => (prev === 'add' ? null : 'add'))
              }
            >
              <Plus size={14} aria-hidden="true" focusable="false" />
              <span>Add</span>
            </button>

            {quickAddOpen && (
              <div
                id="quick-add-menu"
                ref={quickAddMenuRef}
                className="account-menu-dropdown"
                role="menu"
                aria-label="Create new"
                onKeyDown={(e) => handleMenuKeyDown(e, quickAddMenuRef, quickAddTriggerRef)}
              >
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="account-menu-item"
                  onClick={() => openQuickEditor({ kind: 'review' })}
                >
                  <Star size={14} aria-hidden="true" />
                  Review
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="account-menu-item"
                  onClick={() => openQuickEditor({ kind: 'event', defaultStatus: 'pending' })}
                >
                  <CalendarPlus size={14} aria-hidden="true" />
                  Plan / Idea
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="account-menu-item"
                  onClick={() =>
                    openQuickEditor({ kind: 'subject', defaultKind: 'place', lockKind: true })
                  }
                >
                  <MapPin size={14} aria-hidden="true" />
                  Place
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="account-menu-item"
                  onClick={() =>
                    openQuickEditor({ kind: 'subject', defaultKind: 'movie', lockKind: true })
                  }
                >
                  <Film size={14} aria-hidden="true" />
                  Movie / Show
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="icon-btn shrink-0"
            title="Search everything (⌘/Ctrl + K)"
            aria-label="Search everything"
            onClick={() => {
              onOpenHeaderMenuChange(null);
              onOpenGlobalSearch();
            }}
          >
            <Search size={15} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="icon-btn shrink-0"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? (
              <Sun size={15} aria-hidden="true" />
            ) : (
              <Moon size={15} aria-hidden="true" />
            )}
          </button>

          {/* Desktop controls (>= 960px): Kari & Emi profile pill + Sign out */}
          <div className="header-desktop-controls">
            <button
              type="button"
              className={`member-switch-pill ${tab === 'profiles' || tab === 'manage' ? 'active' : ''}`}
              aria-current={tab === 'profiles' ? 'page' : undefined}
              title={`${coupleLabel} — profiles, preferences, wishlist & manage`}
              aria-label={coupleLabel}
              onClick={() => onNavigate('profiles')}
            >
              <span className="header-avatar-pair" aria-hidden="true">
                <MemberAvatar profile={profiles.kari} size="xs" ring />
                <MemberAvatar profile={profiles.emi} size="xs" ring />
              </span>
              {coupleLabel}
            </button>
            {isLocalDemo && (
              <button
                type="button"
                className="icon-btn"
                title={`Switch to ${profiles[otherMemberId].name} (local demo)`}
                aria-label={`Switch to ${profiles[otherMemberId].name}`}
                onClick={() => onSwitchMember(otherMemberId)}
              >
                <ArrowLeftRight size={14} aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              title="Sign out"
              aria-label="Sign out"
              onClick={() => void onLogout()}
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>

          {/* Compact mobile/tablet account dropdown (< 960px) */}
          <div className="account-menu-wrap" ref={accountWrapRef}>
            <button
              ref={accountTriggerRef}
              type="button"
              className={`account-menu-trigger ${tab === 'profiles' || tab === 'manage' ? 'active' : ''}`}
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              aria-controls={accountMenuOpen ? 'account-menu' : undefined}
              aria-label="Profiles and space options"
              onClick={() =>
                onOpenHeaderMenuChange((prev) => (prev === 'account' ? null : 'account'))
              }
            >
              <MemberAvatar profile={currentMember} size="xs" />
              <span>{currentMember.name}</span>
              <ChevronDown size={13} aria-hidden="true" />
            </button>

            {accountMenuOpen && (
              <div
                id="account-menu"
                ref={accountMenuRef}
                className="account-menu-dropdown"
                role="menu"
                aria-label="Profiles and space options"
                onKeyDown={(e) => handleMenuKeyDown(e, accountMenuRef, accountTriggerRef)}
              >
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-current={tab === 'profiles' ? 'page' : undefined}
                  className={`account-menu-item ${tab === 'profiles' ? 'active' : ''}`}
                  onClick={() => onNavigate('profiles')}
                >
                  <Users size={14} aria-hidden="true" />
                  {coupleLabel}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  aria-current={tab === 'manage' ? 'page' : undefined}
                  className={`account-menu-item ${tab === 'manage' ? 'active' : ''}`}
                  onClick={() => onNavigate('manage')}
                >
                  <LayoutDashboard size={14} aria-hidden="true" />
                  Manage
                </button>
                {isLocalDemo && (
                  <button
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    className="account-menu-item"
                    onClick={() => {
                      onSwitchMember(otherMemberId);
                      onOpenHeaderMenuChange(null);
                    }}
                  >
                    <ArrowLeftRight size={14} aria-hidden="true" />
                    Switch to {profiles[otherMemberId].name}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  className="account-menu-item danger"
                  onClick={() => {
                    onOpenHeaderMenuChange(null);
                    void onLogout();
                  }}
                >
                  <LogOut size={14} aria-hidden="true" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
