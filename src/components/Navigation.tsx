'use client'

import Link from 'next/link'
import { useState, useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

import collections from '@/data/photo-collections.json'

const links = collections.map(({ slug, title }, index) => ({ id: index + 1, title, href: `/photo/works/${slug}` }))
const nightfindProjects = links.filter(({ title }) => title.startsWith('Nightfind ')).map((item) => ({
  ...item, title: item.title.slice('Nightfind '.length),
}))
const csaProjects = links.filter(({ title }) => /^(Starry Night|Lantern Fest) /.test(title))
// Everything outside the two groups is listed directly, so a new collection is never left out.
const grouped = new Set([...nightfindProjects, ...csaProjects].map(({ id }) => id))
const featured = links.filter(({ id }) => !grouped.has(id))
const recoveryLinks = [{ id: 0, title: 'All works', href: '/photo/works' }, ...featured]

// Lenient path check (mirrors Nightfind's startsWith approach) so the CSA
// dropdown stays open on its pages without depending on an exact match.
const isCsaPath = (p: string | null): boolean =>
  !!p &&
  (p.startsWith('/photo/works/lantern-fest-') ||
    p.startsWith('/photo/works/starry-night-'))

export default function Navigation({ recovery = false }: { recovery?: boolean }) {
  const projects = recovery ? recoveryLinks : featured
  const rowHeight = recovery ? 44 : 35
  const rawPathname = usePathname()
  // Normalize once so exact matches and startsWith checks work with
  // next.config.js trailingSlash: true (root stays '/').
  const pathname = rawPathname && rawPathname !== '/'
    ? rawPathname.replace(/\/+$/, '') || '/'
    : rawPathname
  const [worksExpanded, setWorksExpanded] = useState(() => {
    // Initialize state based on current path to avoid animation on load
    return pathname === '/photo/works' || pathname?.startsWith('/photo/works/') || false
  })
  const [nightfindExpanded, setNightfindExpanded] = useState(() => {
    return pathname?.startsWith('/photo/works/nightfind-') || false
  })
  const [csaExpanded, setCsaExpanded] = useState(() => {
    return isCsaPath(pathname) || false
  })
  // Phones only: the stylesheet hides the button and shows the links on wider screens.
  const [menuOpen, setMenuOpen] = useState(false)
  const sidebarRef = useRef<HTMLDivElement>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const [hasUserInteracted, setHasUserInteracted] = useState(false)
  const [hasNightfindUserInteracted, setHasNightfindUserInteracted] = useState(false)
  const [hasCsaUserInteracted, setHasCsaUserInteracted] = useState(false)

  // Update state when pathname changes (for navigation between pages)
  useEffect(() => {
    if (pathname === '/photo/works' || pathname?.startsWith('/photo/works/')) {
      setWorksExpanded(true)
    }
    if (pathname?.startsWith('/photo/works/nightfind-')) {
      setNightfindExpanded(true)
    }
    if (isCsaPath(pathname)) {
      setCsaExpanded(true)
    }
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
      menuButtonRef.current?.focus()
    }
    // Close when a tap or keyboard focus lands anywhere else on the page.
    const onLeave = (event: Event) => {
      if (!sidebarRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onLeave)
    document.addEventListener('focusin', onLeave)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onLeave)
      document.removeEventListener('focusin', onLeave)
    }
  }, [menuOpen])

  const handleWorksClick = () => {
    setHasUserInteracted(true)
    setWorksExpanded(!worksExpanded)
  }

  const handleNightfindClick = () => {
    setHasNightfindUserInteracted(true)
    setNightfindExpanded(!nightfindExpanded)
  }

  const handleCsaClick = () => {
    setHasCsaUserInteracted(true)
    setCsaExpanded(!csaExpanded)
  }

  // The works submenu always reserves room for every nested dropdown when open,
  // so toggling a nested dropdown only animates that dropdown - no double
  // height animation that makes collapsing "buffer" / clip in stages.
  const submenuRowCount = projects.length + 1 + nightfindProjects.length + 1 + csaProjects.length
  const submenuMaxHeight = `${submenuRowCount * rowHeight}px`

  const csaActive = isCsaPath(pathname)

  return (
    <div className="sidebar" ref={sidebarRef}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      {recovery && <Link className="portfolio-return" href="/"><span aria-hidden="true">← </span>Portfolio</Link>}
      {!recovery && (
        <button
          type="button"
          ref={menuButtonRef}
          className="menu-toggle"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-controls="photo-menu"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <span />
        </button>
      )}
      <nav
        id="photo-menu"
        aria-label="Photography"
        onClick={(event) => { if ((event.target as Element).closest('a')) setMenuOpen(false) }}
      >
        <div>
          <button 
            type="button"
            onClick={handleWorksClick}
            className={`nav-item ${pathname?.startsWith('/photo/works') ? 'active' : ''}`}
            aria-expanded={worksExpanded}
            aria-controls="works-submenu"
          >
            Works
          </button>
          <div 
            id="works-submenu"
            className="works-submenu"
            aria-hidden={!worksExpanded}
            style={{
              maxHeight: worksExpanded ? submenuMaxHeight : '0',
              opacity: worksExpanded ? 1 : 0,
              visibility: worksExpanded ? 'visible' : 'hidden',
              transition: hasUserInteracted
                ? worksExpanded
                  ? 'visibility 0s, max-height 0.6s ease-out, opacity 0.6s ease-out'
                  : 'max-height 0.6s ease-out, opacity 0.6s ease-out, visibility 0s 0.6s'
                : 'none'
            }}
          >
            {projects.map((project) => {
              // Use regular <a> tag to force full page refresh for horizontal scroll pages
              return (
                <a 
                  key={project.id} 
                  href={project.href}
                  className={pathname === project.href ? 'active' : ''}
                  aria-current={pathname === project.href ? 'page' : undefined}
                  tabIndex={worksExpanded ? undefined : -1}
                >
                  {project.title}
                </a>
              )
            })}
            
            {/* Nested Nightfind dropdown */}
            <button 
              type="button"
              onClick={handleNightfindClick}
              className={pathname?.startsWith('/photo/works/nightfind-') ? 'active' : ''}
              aria-expanded={worksExpanded && nightfindExpanded}
              aria-controls="nightfind-submenu"
              tabIndex={worksExpanded ? undefined : -1}
            >
              Nightfind
            </button>
            <div 
              id="nightfind-submenu"
              aria-hidden={!nightfindExpanded || !worksExpanded}
              style={{
                maxHeight: nightfindExpanded ? `${nightfindProjects.length * rowHeight}px` : '0',
                opacity: nightfindExpanded ? 1 : 0,
                visibility: nightfindExpanded && worksExpanded ? 'visible' : 'hidden',
                overflow: 'hidden',
                transition: hasNightfindUserInteracted
                  ? nightfindExpanded && worksExpanded
                    ? 'visibility 0s, max-height 0.6s ease-out, opacity 0.6s ease-out'
                    : 'max-height 0.6s ease-out, opacity 0.6s ease-out, visibility 0s 0.6s'
                  : 'none'
              }}
            >
              {nightfindProjects.map((project) => {
                return (
                  <a 
                    key={project.id} 
                    href={project.href}
                    aria-label={`Nightfind ${project.title}`}
                    className={pathname === project.href ? 'active' : ''}
                    aria-current={pathname === project.href ? 'page' : undefined}
                    style={{ paddingLeft: '20px' }}
                    tabIndex={worksExpanded && nightfindExpanded ? undefined : -1}
                  >
                    {project.title}
                  </a>
                )
              })}
            </div>

            {/* Nested CSA dropdown */}
            <button 
              type="button"
              onClick={handleCsaClick}
              className={csaActive ? 'active' : ''}
              aria-expanded={worksExpanded && csaExpanded}
              aria-controls="csa-submenu"
              tabIndex={worksExpanded ? undefined : -1}
            >
              CSA
            </button>
            <div 
              id="csa-submenu"
              aria-hidden={!csaExpanded || !worksExpanded}
              style={{
                maxHeight: csaExpanded ? `${csaProjects.length * rowHeight}px` : '0',
                opacity: csaExpanded ? 1 : 0,
                visibility: csaExpanded && worksExpanded ? 'visible' : 'hidden',
                overflow: 'hidden',
                transition: hasCsaUserInteracted
                  ? csaExpanded && worksExpanded
                    ? 'visibility 0s, max-height 0.6s ease-out, opacity 0.6s ease-out'
                    : 'max-height 0.6s ease-out, opacity 0.6s ease-out, visibility 0s 0.6s'
                  : 'none'
              }}
            >
              {csaProjects.map((project) => {
                return (
                  <a 
                    key={project.id} 
                    href={project.href}
                    className={pathname === project.href ? 'active' : ''}
                    aria-current={pathname === project.href ? 'page' : undefined}
                    style={{ paddingLeft: '20px' }}
                    tabIndex={worksExpanded && csaExpanded ? undefined : -1}
                  >
                    {project.title}
                  </a>
                )
              })}
            </div>
          </div>
        </div>
        
        <Link href="/photo/feed" className={`nav-item ${pathname === '/photo/feed' ? 'active' : ''}`} aria-current={pathname === '/photo/feed' ? 'page' : undefined}>
          Feed
        </Link>
        
        <Link href="/photo/about" className={`nav-item ${pathname === '/photo/about' ? 'active' : ''}`} aria-current={pathname === '/photo/about' ? 'page' : undefined}>
          About
        </Link>
        
        <Link href="/photo/contact" className={`nav-item ${pathname === '/photo/contact' ? 'active' : ''}`} aria-current={pathname === '/photo/contact' ? 'page' : undefined}>
          Contact
        </Link>
      </nav>
    </div>
  )
}