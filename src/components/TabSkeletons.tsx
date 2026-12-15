import React from 'react';

export type SkeletonTab = 'home' | 'timeline' | 'photos' | 'places' | 'movies' | 'reviews' | 'profiles' | 'manage';

const Bone: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`skeleton-bone ${className}`} aria-hidden="true" />
);

export const HomeTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Home">
    {/* Page bar */}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Bone className="h-8 w-44 rounded-lg" />
      <div className="flex items-center gap-2">
        <Bone className="h-8 w-24 rounded-full" />
        <Bone className="h-8 w-20 rounded-full" />
        <Bone className="h-8 w-20 rounded-full" />
      </div>
    </div>

    {/* Compact toolbar */}
    <div className="flex items-center gap-2">
      <Bone className="h-9 flex-1 max-w-[420px] rounded-full" />
      <Bone className="h-8 w-20 rounded-full" />
    </div>

    {/* 2-col desktop bento */}
    <div className="home-two-col">
      {/* Plans column */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Bone className="h-5 w-32 rounded-md" />
          <Bone className="h-5 w-8 rounded-full" />
        </div>
        <Bone className="h-10 w-full rounded-2xl" />
        <div className="bg-surface border border-border rounded-[16px] overflow-hidden divide-y divide-surface-tint">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-4 flex items-start justify-between gap-3">
              <div className="flex-1 space-y-2">
                <Bone className="h-4 w-3/4 rounded" />
                <Bone className="h-3 w-1/2 rounded" />
                <div className="flex gap-1.5 pt-0.5">
                  <Bone className="h-5 w-14 rounded-full" />
                  <Bone className="h-5 w-16 rounded-full" />
                </div>
              </div>
              <Bone className="h-7 w-16 rounded-full shrink-0" />
            </div>
          ))}
        </div>
      </div>

      {/* Reviews column */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bone className="h-5 w-44 rounded-md" />
            <Bone className="h-5 w-8 rounded-full" />
          </div>
          <Bone className="h-7 w-52 rounded-full" />
        </div>

        {[1, 2].map((i) => (
          <div
            key={i}
            className="bg-surface border border-border rounded-[16px] p-4 space-y-3 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-surface-tint">
              <Bone className="h-5 w-40 rounded" />
              <Bone className="h-5 w-20 rounded-full" />
            </div>
            <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Bone className="h-5 w-5 rounded-full" />
                  <Bone className="h-3.5 w-16 rounded" />
                </div>
                <Bone className="h-3.5 w-24 rounded" />
                <Bone className="h-3 w-full rounded" />
                <Bone className="h-3 w-4/5 rounded" />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Bone className="h-5 w-5 rounded-full" />
                  <Bone className="h-3.5 w-16 rounded" />
                </div>
                <Bone className="h-3.5 w-24 rounded" />
                <Bone className="h-3 w-full rounded" />
                <Bone className="h-3 w-3/4 rounded" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

export const TimelineTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Timeline">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <Bone className="h-8 w-32 rounded-lg" />
        <Bone className="h-5 w-20 rounded-full" />
      </div>
      <Bone className="h-8 w-28 rounded-full" />
    </div>

    <div className="flex items-center gap-2">
      <Bone className="h-9 flex-1 max-w-[420px] rounded-full" />
      <Bone className="h-8 w-20 rounded-full" />
    </div>

    {/* Throwback strip */}
    <div className="bg-surface border border-border rounded-[16px] px-4 py-3 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 flex-1">
        <Bone className="h-5 w-24 rounded-full" />
        <Bone className="h-4 w-48 rounded" />
      </div>
      <Bone className="h-7 w-20 rounded-full" />
    </div>

    {/* Vertical timeline skeleton */}
    <div className="max-w-[920px] mx-auto space-y-5 pt-2">
      <div className="flex justify-center">
        <Bone className="h-7 w-32 rounded-full" />
      </div>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="grid grid-cols-[minmax(0,1fr)_44px_minmax(0,1fr)] items-center max-[700px]:grid-cols-1"
        >
          <div className={i % 2 === 0 ? '' : 'max-[700px]:hidden'}>
            {i % 2 === 0 ? (
              <div className="bg-surface border border-border rounded-[16px] p-4 space-y-2.5">
                <Bone className="h-4 w-2/3 rounded" />
                <Bone className="h-3 w-full rounded" />
                <Bone className="h-3 w-4/5 rounded" />
              </div>
            ) : (
              <div className="flex justify-end pr-2">
                <Bone className="h-4 w-24 rounded" />
              </div>
            )}
          </div>
          <div className="flex justify-center max-[700px]:hidden">
            <Bone className="h-3.5 w-3.5 rounded-full" />
          </div>
          <div className={i % 2 === 1 ? '' : 'max-[700px]:hidden'}>
            {i % 2 === 1 ? (
              <div className="bg-surface border border-border rounded-[16px] p-4 space-y-2.5">
                <Bone className="h-4 w-2/3 rounded" />
                <Bone className="h-3 w-full rounded" />
                <Bone className="h-3 w-4/5 rounded" />
              </div>
            ) : (
              <div className="pl-2">
                <Bone className="h-4 w-24 rounded" />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const PlacesTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Places">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <Bone className="h-8 w-44 rounded-lg" />
        <Bone className="h-5 w-10 rounded-full" />
      </div>
      <Bone className="h-8 w-36 rounded-full" />
    </div>

    <div className="flex flex-wrap items-center gap-2">
      <Bone className="h-9 flex-1 max-w-[420px] rounded-full" />
      <Bone className="h-8 w-32 rounded-full" />
      <Bone className="h-8 w-20 rounded-full" />
    </div>

    <div className="card-grid">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="bg-surface border border-border rounded-[16px] p-4 space-y-3 shadow-soft"
        >
          <div className="flex items-center justify-between">
            <Bone className="h-5 w-16 rounded-full" />
            <Bone className="h-5 w-12 rounded-full" />
          </div>
          <Bone className="h-5 w-3/4 rounded" />
          <Bone className="h-3.5 w-full rounded" />
          <Bone className="h-3.5 w-5/6 rounded" />
          <div className="flex gap-1.5 pt-1 border-t border-surface-tint">
            <Bone className="h-5 w-16 rounded-full" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ProfilesTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Profiles">
    <div className="flex items-center justify-between gap-3">
      <Bone className="h-8 w-36 rounded-lg" />
      <Bone className="h-8 w-28 rounded-full" />
    </div>

    <div className="profiles-sbs-grid">
      {[1, 2].map((col) => (
        <div key={col} className="space-y-3">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex items-center gap-2.5">
              <Bone className="h-10 w-10 rounded-full shrink-0" />
              <div className="space-y-1.5">
                <Bone className="h-4 w-24 rounded" />
                <Bone className="h-3 w-40 rounded" />
              </div>
            </div>
            <Bone className="h-7 w-16 rounded-full" />
          </div>

          <div className="bg-surface border border-border rounded-[16px] p-4 space-y-3 shadow-soft">
            <div className="flex items-center justify-between">
              <Bone className="h-4 w-28 rounded" />
              <Bone className="h-6 w-16 rounded-full" />
            </div>
            {[1, 2, 3].map((row) => (
              <div key={row} className="py-2 border-t border-surface-tint space-y-1.5">
                <Bone className="h-4 w-2/3 rounded" />
                <Bone className="h-3 w-5/6 rounded" />
              </div>
            ))}
          </div>

          <div className="bg-surface border border-border rounded-[16px] p-4 space-y-3 shadow-soft">
            <div className="flex items-center justify-between">
              <Bone className="h-4 w-24 rounded" />
              <Bone className="h-6 w-16 rounded-full" />
            </div>
            {[1, 2].map((row) => (
              <div key={row} className="py-2 border-t border-surface-tint space-y-1.5">
                <Bone className="h-4 w-3/4 rounded" />
                <Bone className="h-3 w-1/2 rounded" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ManageTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Manage Dashboard">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1.5">
        <Bone className="h-8 w-44 rounded-lg" />
        <Bone className="h-4 w-72 rounded" />
      </div>
      <div className="flex items-center gap-2">
        <Bone className="h-8 w-24 rounded-full" />
        <Bone className="h-8 w-28 rounded-full" />
      </div>
    </div>

    {/* KPI Bento */}
    <div className="grid grid-cols-6 gap-2.5 max-[960px]:grid-cols-3 max-[540px]:grid-cols-2">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="bg-surface border border-border rounded-[16px] p-3.5 space-y-2 shadow-soft"
        >
          <Bone className="h-3.5 w-16 rounded" />
          <Bone className="h-7 w-10 rounded" />
          <Bone className="h-3 w-20 rounded" />
        </div>
      ))}
    </div>

    {/* Segmented tabs + search */}
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <Bone className="h-9 w-96 max-w-full rounded-full" />
      <Bone className="h-9 w-56 rounded-full" />
    </div>

    {/* Rows */}
    <div className="bg-surface border border-border rounded-[16px] overflow-hidden divide-y divide-surface-tint">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex-1 space-y-1.5">
            <Bone className="h-4 w-1/3 rounded" />
            <Bone className="h-3 w-1/2 rounded" />
          </div>
          <div className="flex items-center gap-2">
            <Bone className="h-7 w-16 rounded-full" />
            <Bone className="h-7 w-7 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  </div>
);

export const ReviewsTabSkeleton: React.FC = () => (
  <div className="space-y-4" role="status" aria-busy="true" aria-label="Loading Reviews">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <Bone className="h-8 w-32 rounded-lg" />
        <Bone className="h-5 w-12 rounded-full" />
      </div>
      <Bone className="h-8 w-32 rounded-full" />
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <Bone key={i} className="h-7 w-24 rounded-full" />
        ))}
      </div>
      <Bone className="h-7 w-52 rounded-full" />
    </div>

    <div className="flex items-center gap-2">
      <Bone className="h-9 flex-1 max-w-[420px] rounded-full" />
      <Bone className="h-8 w-20 rounded-full" />
    </div>

    <div className="space-y-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="bg-surface border border-border rounded-[16px] p-4 space-y-3 shadow-soft"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-surface-tint">
            <Bone className="h-5 w-44 rounded" />
            <Bone className="h-5 w-20 rounded-full" />
          </div>
          <div className="grid grid-cols-2 gap-4 max-[700px]:grid-cols-1">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Bone className="h-5 w-5 rounded-full" />
                <Bone className="h-3.5 w-16 rounded" />
              </div>
              <Bone className="h-3.5 w-24 rounded" />
              <Bone className="h-3 w-full rounded" />
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Bone className="h-5 w-5 rounded-full" />
                <Bone className="h-3.5 w-16 rounded" />
              </div>
              <Bone className="h-3.5 w-24 rounded" />
              <Bone className="h-3 w-4/5 rounded" />
            </div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

const PhotosTabSkeleton: React.FC = () => (
  <div className="space-y-3" aria-hidden="true">
    <div className="flex items-center justify-between gap-2">
      <Bone className="h-7 w-28 rounded-md" />
      <Bone className="h-8 w-28 rounded-full" />
    </div>
    <div className="photo-cal max-w-[760px] mx-auto">
      <div className="flex items-center justify-between mb-3">
        <Bone className="h-6 w-40 rounded" />
        <Bone className="h-4 w-24 rounded" />
      </div>
      <div className="grid grid-cols-7 gap-2">
        {Array.from({ length: 35 }).map((_, i) => (
          <Bone key={i} className="aspect-square rounded-[10px]" />
        ))}
      </div>
    </div>
  </div>
);

export const TabSkeleton: React.FC<{ tab: SkeletonTab }> = ({ tab }) => {
  switch (tab) {
    case 'home':
      return <HomeTabSkeleton />;
    case 'timeline':
      return <TimelineTabSkeleton />;
    case 'photos':
      return <PhotosTabSkeleton />;
    case 'places':
    case 'movies':
      return <PlacesTabSkeleton />;
    case 'reviews':
      return <ReviewsTabSkeleton />;
    case 'profiles':
      return <ProfilesTabSkeleton />;
    case 'manage':
      return <ManageTabSkeleton />;
  }
};

export const AppShellSkeleton: React.FC<{ tab: SkeletonTab }> = ({ tab }) => (
  <div className="app-shell">
    <aside className="cozy-sidebar" aria-hidden="true">
      <div className="sidebar-top">
        <div className="flex items-center gap-2.5">
          <Bone className="h-8 w-8 rounded-[10px]" />
          <Bone className="h-5 w-24 rounded-md" />
        </div>
        <Bone className="h-7 w-7 rounded-lg" />
      </div>
      <div className="sidebar-actions">
        <Bone className="h-9 w-full rounded-[12px]" />
        <Bone className="h-9 w-full rounded-[12px]" />
      </div>
      <div className="sidebar-scroll space-y-1.5 pt-2">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <Bone key={i} className="h-9 w-full rounded-[11px]" />
        ))}
      </div>
      <div className="sidebar-footer">
        <Bone className="h-11 w-full rounded-[13px]" />
      </div>
    </aside>
    <div className="app-content-area">
      <main className="cozy-main">
        <TabSkeleton tab={tab} />
      </main>
    </div>
  </div>
);
