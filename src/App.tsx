import React, { useState, useEffect, useRef } from 'react';
import { 
  Utensils, Wine, Briefcase, Lock, Mail, ShieldCheck, 
  FileText, Code, Settings, LogOut, Check, 
  Copy, Edit3, Plus, Trash2, Search, AlertCircle, Eye, RefreshCw, CheckCircle2,
  ArrowUp, ArrowDown, Star, AlertTriangle, BookOpen, Users, ChevronLeft, ChevronRight, Menu as MenuIcon, X, GripVertical, PlusCircle,
  EyeOff, Key, Power, Layers, FolderPlus, Sparkles, ExternalLink
} from 'lucide-react';
import { fullWineMenu } from './data/wineData';
import { fullBusinessLunchMenu } from './data/businessLunchData';
import { fullAllaCartaMenu } from './data/allaCartaData';
import { fullSerataBollitoMenu } from './data/serataBollitoData';

interface AllergenDefinition {
  id: number;
  name: string;
  subAllergens: string[];
}

const DEFAULT_EUROPEAN_ALLERGENS: AllergenDefinition[] = [
  {
    id: 1,
    name: "1. Cereali contenenti glutine (grano, segale, orzo, avena, farro, kamut)",
    subAllergens: ["Grano", "Segale", "Orzo", "Avena", "Farro", "Kamut"]
  },
  { id: 2, name: "2. Crostacei", subAllergens: [] },
  { id: 3, name: "3. Uova", subAllergens: [] },
  { id: 4, name: "4. Pesce", subAllergens: [] },
  { id: 5, name: "5. Arachidi", subAllergens: [] },
  { id: 6, name: "6. Soia", subAllergens: [] },
  {
    id: 7,
    name: "7. Latte e derivati (latte vaccino, latte ovino, latte caprino)",
    subAllergens: ["Latte vaccino", "Latte ovino", "Latte caprino"]
  },
  {
    id: 8,
    name: "8. Frutta a guscio (mandorle, noci, nocciole, anacardi, pistacchi)",
    subAllergens: ["Mandorle", "Noci", "Nocciole", "Anacardi", "Pistacchi"]
  },
  { id: 9, name: "9. Sedano", subAllergens: [] },
  { id: 10, name: "10. Senape", subAllergens: [] },
  { id: 11, name: "11. Sesamo", subAllergens: [] },
  {
    id: 12,
    name: "12. Anidride solforosa e solfiti (prodotto congelato, vino Bianco)",
    subAllergens: ["Prodotto congelato", "Vino Bianco"]
  },
  { id: 13, name: "13. Lupini", subAllergens: [] },
  {
    id: 14,
    name: "14. Molluschi (gasteropodi, bivalvi, cefalopodi)",
    subAllergens: ["Gasteropodi", "Bivalvi", "Cefalopodi"]
  }
];

const mergeAllergensWithDefaults = (apiAllergens?: any[]): AllergenDefinition[] => {
  if (!Array.isArray(apiAllergens) || apiAllergens.length === 0) {
    return DEFAULT_EUROPEAN_ALLERGENS;
  }
  return DEFAULT_EUROPEAN_ALLERGENS.map((def) => {
    const match = apiAllergens.find((a: any) => Number(a?.id) === def.id);
    if (!match) return def;
    const subAllergens = Array.isArray(match.subAllergens) && match.subAllergens.length > 0
      ? match.subAllergens
      : def.subAllergens;
    return {
      id: def.id,
      name: match.name || def.name,
      subAllergens
    };
  });
};

const getItemSubAllergens = (item: any, algId: number): string[] => {
  const map = item?.subAllergens;
  if (!map || typeof map !== 'object' || Array.isArray(map)) return [];
  const raw = map[String(algId)] ?? map[algId];
  return Array.isArray(raw) ? raw.filter((s: any) => typeof s === 'string' && s.trim().length > 0) : [];
};

export default function App() {
  const urlParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isEmbed = urlParams ? (urlParams.get('embed') === '1' || urlParams.get('embed') === 'true') : false;
  const requestedMenuParam = urlParams ? (urlParams.get('menu') || '') : '';
  const initialMenuKey = (requestedMenuParam === 'bollito' || requestedMenuParam === 'serata-bollito' || requestedMenuParam === 'serata_bollito')
    ? 'serata_bollito'
    : (requestedMenuParam || 'alla_carta');
  const [activeTab, setActiveTab] = useState<'frontend' | 'admin'>('frontend');
  const [adminSection, setAdminSection] = useState<'menus' | 'users' | 'new_menu' | 'embeds'>('menus');
  const [selectedMenuType, setSelectedMenuType] = useState<string>(initialMenuKey);
  const [menusData, setMenusData] = useState<any>(null);
  const [allergensList, setAllergensList] = useState<AllergenDefinition[]>(DEFAULT_EUROPEAN_ALLERGENS);
  const [customSubInputs, setCustomSubInputs] = useState<Record<string, string>>({});
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAllergensModal, setShowAllergensModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Active category on scroll and sticky bar state
  const [activeCategory, setActiveCategory] = useState<string>('');
  const categoryNavRef = useRef<HTMLDivElement>(null);

  // Drag and drop state
  const [draggedItem, setDraggedItem] = useState<{ catIndex: number; itemIndex: number } | null>(null);

  // Admin auth state with server-verified session
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [authStep, setAuthStep] = useState<'login' | '2fa' | 'dashboard'>('login');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorEmail, setTwoFactorEmail] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [authError, setAuthError] = useState('');

  // Admin edit states
  const [editingMenu, setEditingMenu] = useState<any>(null);
  const [copiedEmbed, setCopiedEmbed] = useState<string | null>(null);

  // New menu form state
  const [newMenuKey, setNewMenuKey] = useState('');
  const [newMenuTitle, setNewMenuTitle] = useState('');
  const [newMenuSlug, setNewMenuSlug] = useState('');

  // New user form state with password & auto-generation
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('Gestore');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const currentMenu = menusData ? menusData[selectedMenuType] : null;

  const getStoredAuthToken = (): string => {
    if (authToken) return authToken;
    try {
      const raw = localStorage.getItem('pinetina_admin_session');
      if (!raw) return '';
      const parsed = JSON.parse(raw);
      return typeof parsed?.token === 'string' ? parsed.token : '';
    } catch {
      return '';
    }
  };

  const getAuthHeaders = (includeContentType = true): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (includeContentType) headers['Content-Type'] = 'application/json';
    const token = getStoredAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  const invalidateClientSession = (message?: string) => {
    setIsAdminLoggedIn(false);
    setAuthStep('login');
    setAuthToken('');
    setTwoFactorCode('');
    setAdminUsers([]);
    localStorage.removeItem('pinetina_admin_session');
    if (message) setAuthError(message);
  };

  const fetchAdminUsers = async (tokenOverride?: string) => {
    try {
      const token = tokenOverride || getStoredAuthToken();
      const res = await fetch('/api/users', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (res.status === 401) {
        invalidateClientSession();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.users)) {
        setAdminUsers(data.users);
      }
    } catch (e) {
      console.error('Error fetching admin users:', e);
    }
  };

  useEffect(() => {
    fetchData();

    const verifyStoredSession = async () => {
      try {
        const storedSession = localStorage.getItem('pinetina_admin_session');
        if (!storedSession) return;
        const session = JSON.parse(storedSession);
        if (!session || !session.expiresAt || session.expiresAt <= Date.now() || !session.token) {
          localStorage.removeItem('pinetina_admin_session');
          return;
        }
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${session.token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated) {
            setAuthToken(session.token);
            setIsAdminLoggedIn(true);
            setAuthStep('dashboard');
            if (data.username || session.username) {
              setLoginUsername(data.username || session.username);
            }
            fetchAdminUsers(session.token);
            return;
          }
        }
        localStorage.removeItem('pinetina_admin_session');
      } catch (e) {
        console.error('Session verification error:', e);
        localStorage.removeItem('pinetina_admin_session');
      }
    };

    verifyStoredSession();
  }, []);

  const fetchData = async () => {
    try {
      const res = await fetch('/api/menus', { credentials: 'include' });
      const data = await res.json();
      const loadedMenus = data.menus || {};
      
      // Assicura che il Menù Alla Carta contenga tutte le portate e categorie autunnali complete (Pag. 0001 - 0004)
      if (!loadedMenus.alla_carta || !loadedMenus.alla_carta.categories || loadedMenus.alla_carta.categories.length < 5) {
        loadedMenus.alla_carta = fullAllaCartaMenu;
      }

      // Assicura che la Carta dei Vini contenga tutte le 12 categorie complete
      if (!loadedMenus.vini || !loadedMenus.vini.categories || loadedMenus.vini.categories.length < 5) {
        loadedMenus.vini = fullWineMenu;
      }

      // Assicura che il Menù Business Lunch contenga tutte le categorie e prodotti della settimana
      if (!loadedMenus.business_lunch || !loadedMenus.business_lunch.categories || loadedMenus.business_lunch.categories.length < 5) {
        loadedMenus.business_lunch = fullBusinessLunchMenu;
      }

      // Assicura che il Menù Serata Bollito sia sempre presente e aggiornato
      if (!loadedMenus.serata_bollito || !loadedMenus.serata_bollito.categories || loadedMenus.serata_bollito.categories.length < 4) {
        loadedMenus.serata_bollito = fullSerataBollitoMenu;
      }

      setMenusData(loadedMenus);
      setAllergensList(mergeAllergensWithDefaults(data.allergens));
      setAdminUsers(data.users || []);
      const menuToSelect = (loadedMenus && loadedMenus[initialMenuKey]) ? initialMenuKey : (loadedMenus && Object.keys(loadedMenus)[0] ? Object.keys(loadedMenus)[0] : 'alla_carta');
      setSelectedMenuType(menuToSelect);
      if (loadedMenus && loadedMenus[menuToSelect]) {
        setEditingMenu(JSON.parse(JSON.stringify(loadedMenus[menuToSelect])));
      }
      setLoading(false);
    } catch (err) {
      console.error('Error fetching data:', err);
      // Fallback robusto con tutti i menù ufficiali completi
      const fallbackMenus = {
        alla_carta: fullAllaCartaMenu,
        business_lunch: fullBusinessLunchMenu,
        serata_bollito: fullSerataBollitoMenu,
        vini: fullWineMenu
      };
      setMenusData(fallbackMenus);
      setAllergensList(DEFAULT_EUROPEAN_ALLERGENS);
      setSelectedMenuType(initialMenuKey in fallbackMenus ? initialMenuKey : 'alla_carta');
      setEditingMenu(JSON.parse(JSON.stringify(fallbackMenus[initialMenuKey in fallbackMenus ? initialMenuKey as keyof typeof fallbackMenus : 'alla_carta'])));
      setLoading(false);
    }
  };

  // Scroll Spy: rileva automaticamente la portata attualmente visibile nello scroll
  useEffect(() => {
    const handleScroll = () => {
      if (activeTab === 'frontend' && currentMenu?.categories?.length) {
        const scrollPosition = window.scrollY + 140;
        const categories = currentMenu.categories;
        for (let i = categories.length - 1; i >= 0; i--) {
          const el = document.getElementById(`cat-${categories[i].id}`);
          if (el && scrollPosition >= el.offsetTop) {
            setActiveCategory(categories[i].id);
            return;
          }
        }
        if (categories[0]) {
          setActiveCategory(categories[0].id);
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeTab, currentMenu]);

  // Centra automaticamente la portata attiva nella barra orizzontale su mobile
  useEffect(() => {
    if (!activeCategory || !categoryNavRef.current) return;
    const activeBtn = categoryNavRef.current.querySelector(`[data-cat-id="${activeCategory}"]`) as HTMLElement;
    if (activeBtn) {
      const container = categoryNavRef.current;
      const targetLeft = activeBtn.offsetLeft - (container.clientWidth / 2) + (activeBtn.clientWidth / 2);
      container.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, [activeCategory]);

  const scrollCategoryNav = (direction: 'left' | 'right') => {
    if (categoryNavRef.current) {
      const scrollAmount = direction === 'left' ? -220 : 220;
      categoryNavRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollToCategory = (catId: string) => {
    setActiveCategory(catId);
    const el = document.getElementById(`cat-${catId}`);
    if (el) {
      const yOffset = -70; // offset ottimizzato per la barra indice sticky
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  // Aggiornamento dinamico SEO (Title, Meta Description, OpenGraph e Schema.org JSON-LD)
  useEffect(() => {
    if (!currentMenu) return;

    // Titolo dinamico
    const seoTitle = currentMenu.seoTitle || `${currentMenu.title} | Ristorante La Pinetina`;
    document.title = seoTitle;

    // Meta Description dinamica
    const seoDesc = currentMenu.seoDescription || (currentMenu.subtitle ? `${currentMenu.title} - ${currentMenu.subtitle}` : 'Scopri i menù digitali del Ristorante La Pinetina.');
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', seoDesc);

    // OpenGraph & Twitter
    let ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', seoTitle);

    let ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', seoDesc);

    let twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', seoTitle);

    let twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', seoDesc);

    // Schema.org JSON-LD structured data injection
    let schemaScript = document.getElementById('pinetina-seo-schema') as HTMLScriptElement | null;
    if (!schemaScript) {
      schemaScript = document.createElement('script');
      schemaScript.id = 'pinetina-seo-schema';
      schemaScript.type = 'application/ld+json';
      document.head.appendChild(schemaScript);
    }

    const restaurantSchema = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Restaurant",
          "@id": "https://ristorantelapinetina.it/#restaurant",
          "name": "Ristorante La Pinetina",
          "image": "https://ristorantelapinetina.it/wp-content/uploads/2026/05/La-Pinetina_15.jpg",
          "telephone": "+39 031 931211",
          "url": "https://ristorantelapinetina.it",
          "servesCuisine": ["Italian", "Lombard", "Traditional", "Seafood", "Mediterranean"],
          "priceRange": "€€€",
          "address": {
            "@type": "PostalAddress",
            "streetAddress": "Via al Golf, 4",
            "addressLocality": "Appiano Gentile",
            "postalCode": "22070",
            "addressRegion": "CO",
            "addressCountry": "IT"
          },
          "hasMenu": "https://ristorantelapinetina.it/menu"
        },
        {
          "@type": "Menu",
          "@id": `https://ristorantelapinetina.it/#menu-${selectedMenuType}`,
          "name": currentMenu.title,
          "description": seoDesc,
          "inLanguage": "it",
          "hasMenuSection": (currentMenu.categories || []).map((cat: any) => ({
            "@type": "MenuSection",
            "name": cat.name,
            "description": cat.description || "",
            "hasMenuItem": (cat.items || []).map((it: any) => ({
              "@type": "MenuItem",
              "name": it.name,
              "description": it.description || "",
              "offers": {
                "@type": "Offer",
                "price": it.price && it.price !== "Incluso" ? it.price.replace('€', '').trim() : "40",
                "priceCurrency": "EUR"
              }
            }))
          }))
        },
        ...(selectedMenuType === 'serata_bollito' ? [{
          "@type": "FoodEvent",
          "@id": "https://ristorantelapinetina.it/#event-serata-bollito",
          "name": "Serata Bollito - Ristorante La Pinetina",
          "description": "Tutti i giovedì a cena: Gran carrello dei bolliti misti della tradizione con muscolo di scottona, lingua salmistrata, biancostato, cotechino artigianale, mondeghino dello chef, salse tradizionali, contorni caldi e calice di vino a 40€ a persona (coperto e acqua inclusi).",
          "image": "/assets/aistudio/856168488_1125687653204309_8462498844499878684_n_ad3aa721.jpg",
          "eventSchedule": {
            "@type": "Schedule",
            "repeatFrequency": "P1W",
            "byDay": "https://schema.org/Thursday",
            "startTime": "19:30",
            "endTime": "23:00"
          },
          "offers": {
            "@type": "Offer",
            "price": "40.00",
            "priceCurrency": "EUR",
            "availability": "https://schema.org/InStock",
            "description": "40€ a persona · Coperto, acqua e calice di vino a scelta inclusi"
          },
          "location": {
            "@type": "Place",
            "name": "Ristorante La Pinetina",
            "address": {
              "@type": "PostalAddress",
              "streetAddress": "Via al Golf, 4",
              "addressLocality": "Appiano Gentile",
              "postalCode": "22070",
              "addressRegion": "CO",
              "addressCountry": "IT"
            }
          }
        }] : [])
      ]
    };

    schemaScript.textContent = JSON.stringify(restaurantSchema, null, 2).replace(/</g, '\\u003c');
  }, [selectedMenuType, currentMenu]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUsername, password: loginPassword })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setTwoFactorEmail(data.email || '');
        setAuthStep('2fa');
      } else {
        setAuthError(data.error || 'Credenziali non valide');
      }
    } catch (err) {
      setAuthError('Errore di connessione al server');
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: twoFactorCode })
      });
      const data = await res.json();
      if (res.ok && data.success && data.token) {
        setAuthToken(data.token);
        setIsAdminLoggedIn(true);
        setAuthStep('dashboard');
        setLoginPassword('');

        // Memorizza token e riferimento sessione (verificato lato server) per 24 ore
        localStorage.setItem('pinetina_admin_session', JSON.stringify({
          token: data.token,
          username: data.username || loginUsername,
          loginTime: Date.now(),
          expiresAt: Date.now() + 24 * 60 * 60 * 1000
        }));

        fetchAdminUsers(data.token);
      } else {
        setAuthError(data.error || 'Codice 2FA errato');
      }
    } catch (err) {
      setAuthError('Errore durante la verifica');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
    } catch {
      // Ignore network errors on logout
    }
    setLoginUsername('');
    setLoginPassword('');
    setShowLoginPassword(false);
    setTwoFactorEmail('');
    invalidateClientSession();
  };

  const handleSaveMenuChanges = async () => {
    try {
      const res = await fetch(`/api/menus/${encodeURIComponent(selectedMenuType)}`, {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(true),
        body: JSON.stringify(editingMenu)
      });
      if (res.status === 401) {
        invalidateClientSession('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        alert('Menù aggiornato con successo sul database MySQL!');
        fetchData();
      } else {
        alert('Errore nel salvataggio: ' + (data.error || ''));
      }
    } catch (err) {
      alert('Errore di connessione.');
    }
  };

  const handleCreateNewMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenuTitle.trim()) {
      alert('Il titolo del menù è obbligatorio.');
      return;
    }

    // Genera una chiave URL-safe e pulita (es. 'menu_vigilia_2026')
    const autoKey = newMenuTitle
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');

    const safeKey = (newMenuKey.trim() || autoKey)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || ('menu_' + Date.now());

    const safeSlug = (newMenuSlug.trim() || safeKey.replace(/_/g, '-'))
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '');

    try {
      const res = await fetch('/api/menus', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ key: safeKey, title: newMenuTitle.trim(), slug: safeSlug })
      });
      if (res.status === 401) {
        invalidateClientSession('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        alert('Nuovo menù creato con successo!');
        setMenusData(data.menus);
        setSelectedMenuType(safeKey);
        setEditingMenu(data.menus[safeKey]);
        setNewMenuKey('');
        setNewMenuTitle('');
        setNewMenuSlug('');
        setAdminSection('menus');
      } else {
        alert('Errore: ' + (data.error || 'Impossibile creare il menù'));
      }
    } catch (err) {
      alert('Errore di connessione.');
    }
  };

  const handleDeleteMenu = async () => {
    if (!menusData || Object.keys(menusData).length <= 1) {
      alert('Non puoi eliminare l\'unico menù presente nel sistema.');
      return;
    }
    const menuTitle = editingMenu?.title || selectedMenuType;
    if (!confirm(`Sei sicuro di voler eliminare DEFINITIVAMENTE il menù "${menuTitle}"?\n\nQuesta operazione rimuoverà il menù e tutte le sue portate dal database MySQL.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/menus/${encodeURIComponent(selectedMenuType)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (res.status === 401) {
        invalidateClientSession('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        alert(`Menù "${menuTitle}" eliminato con successo!`);
        setMenusData(data.menus);
        const remainingKeys = Object.keys(data.menus);
        if (remainingKeys.length > 0) {
          setSelectedMenuType(remainingKeys[0]);
          setEditingMenu(JSON.parse(JSON.stringify(data.menus[remainingKeys[0]])));
        }
      } else {
        alert('Errore eliminazione: ' + (data.error || 'Impossibile eliminare menù'));
      }
    } catch (err) {
      alert('Errore di connessione durante l\'eliminazione del menù.');
    }
  };

  const handleAddCategory = () => {
    if (!editingMenu) return;
    const newCatId = 'cat_' + Date.now();
    const cats = [...(editingMenu.categories || [])];
    cats.push({
      id: newCatId,
      name: 'Nuova Categoria',
      description: '',
      items: [
        {
          id: 'item_' + Date.now(),
          name: '',
          description: '',
          price: '',
          allergens: [],
          extras: [],
          isFeatured: false
        }
      ]
    });
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const handleDeleteCategory = (catIndex: number) => {
    const catName = editingMenu.categories[catIndex]?.name || 'questa categoria';
    if (!confirm(`Sei sicuro di voler eliminare la categoria "${catName}" e tutti i piatti al suo interno?`)) {
      return;
    }
    const cats = editingMenu.categories.filter((_: any, i: number) => i !== catIndex);
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const moveCategory = (catIndex: number, direction: 'up' | 'down') => {
    const cats = [...editingMenu.categories];
    const targetIndex = direction === 'up' ? catIndex - 1 : catIndex + 1;
    if (targetIndex < 0 || targetIndex >= cats.length) return;
    const temp = cats[catIndex];
    cats[catIndex] = cats[targetIndex];
    cats[targetIndex] = temp;
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const generateRandomPassword = () => {
    const charset = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*';
    const length = 14;
    const randomValues = new Uint32Array(length);
    window.crypto.getRandomValues(randomValues);
    let pwd = '';
    for (let i = 0; i < length; i++) {
      pwd += charset.charAt(randomValues[i] % charset.length);
    }
    setNewUserPassword(pwd);
    setShowPassword(true);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName || !newUserEmail) return;
    if (!newUserPassword || newUserPassword.trim().length < 10) {
      alert('Inserisci o genera una password di almeno 10 caratteri.');
      return;
    }
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        credentials: 'include',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ 
          username: newUserName, 
          email: newUserEmail, 
          role: newUserRole,
          password: newUserPassword.trim()
        })
      });
      if (res.status === 401) {
        invalidateClientSession('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminUsers(data.users);
        setNewUserName('');
        setNewUserEmail('');
        setNewUserPassword('');
        setCopiedPassword(false);
        alert('Nuovo utente aggiunto con successo con le credenziali impostate!');
      } else {
        alert('Errore: ' + (data.error || 'Impossibile aggiungere utente'));
      }
    } catch (err) {
      alert('Errore aggiunta utente.');
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm('Sei sicuro di voler eliminare questo utente?')) return;
    try {
      const res = await fetch(`/api/users/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(false)
      });
      if (res.status === 401) {
        invalidateClientSession('Sessione scaduta. Effettua nuovamente il login.');
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminUsers(data.users);
      } else {
        alert('Errore: ' + (data.error || 'Impossibile eliminare utente'));
      }
    } catch (err) {
      alert('Errore eliminazione.');
    }
  };

  const moveItem = (catIndex: number, itemIndex: number, direction: 'up' | 'down') => {
    const cats = [...editingMenu.categories];
    const items = [...cats[catIndex].items];
    const targetIndex = direction === 'up' ? itemIndex - 1 : itemIndex + 1;
    if (targetIndex < 0 || targetIndex >= items.length) return;
    const temp = items[itemIndex];
    items[itemIndex] = items[targetIndex];
    items[targetIndex] = temp;
    cats[catIndex].items = items;
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const handleDragStart = (catIndex: number, itemIndex: number) => {
    setDraggedItem({ catIndex, itemIndex });
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetCatIndex: number, targetItemIndex: number) => {
    if (!draggedItem) return;
    const { catIndex: sourceCatIndex, itemIndex: sourceItemIndex } = draggedItem;
    
    const cats = [...editingMenu.categories];
    const sourceItems = [...cats[sourceCatIndex].items];
    const [movedItem] = sourceItems.splice(sourceItemIndex, 1);

    if (sourceCatIndex === targetCatIndex) {
      sourceItems.splice(targetItemIndex, 0, movedItem);
      cats[sourceCatIndex].items = sourceItems;
    } else {
      const targetItems = [...cats[targetCatIndex].items];
      targetItems.splice(targetItemIndex, 0, movedItem);
      cats[sourceCatIndex].items = sourceItems;
      cats[targetCatIndex].items = targetItems;
    }

    setEditingMenu({ ...editingMenu, categories: cats });
    setDraggedItem(null);
  };

  const toggleItemAllergen = (catIndex: number, itemIndex: number, algId: number) => {
    const cats = [...editingMenu.categories];
    const item = { ...cats[catIndex].items[itemIndex] };
    const currentAllergens: number[] = Array.isArray(item.allergens) ? [...item.allergens] : [];
    if (currentAllergens.includes(algId)) {
      item.allergens = currentAllergens.filter((id: number) => id !== algId);
      if (item.subAllergens && typeof item.subAllergens === 'object' && !Array.isArray(item.subAllergens)) {
        const nextSubs = { ...item.subAllergens };
        delete nextSubs[String(algId)];
        delete nextSubs[algId];
        if (Object.keys(nextSubs).length > 0) {
          item.subAllergens = nextSubs;
        } else {
          delete item.subAllergens;
        }
      }
    } else {
      item.allergens = [...currentAllergens, algId].sort((a, b) => a - b);
    }
    cats[catIndex].items[itemIndex] = item;
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const toggleItemSubAllergen = (catIndex: number, itemIndex: number, algId: number, subName: string) => {
    const cats = [...editingMenu.categories];
    const item = { ...cats[catIndex].items[itemIndex] };
    const currentSubs = getItemSubAllergens(item, algId);
    const exists = currentSubs.some((s) => s.toLowerCase() === subName.toLowerCase());
    const updatedSubs = exists
      ? currentSubs.filter((s) => s.toLowerCase() !== subName.toLowerCase())
      : [...currentSubs, subName];

    const nextMap: Record<string, string[]> =
      item.subAllergens && typeof item.subAllergens === 'object' && !Array.isArray(item.subAllergens)
        ? { ...item.subAllergens }
        : {};
    delete nextMap[algId as any];

    if (updatedSubs.length > 0) {
      nextMap[String(algId)] = updatedSubs;
    } else {
      delete nextMap[String(algId)];
    }

    if (Object.keys(nextMap).length > 0) {
      item.subAllergens = nextMap;
    } else {
      delete item.subAllergens;
    }

    cats[catIndex].items[itemIndex] = item;
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const addCustomSubAllergen = (catIndex: number, itemIndex: number, algId: number, inputKey: string) => {
    const rawVal = (customSubInputs[inputKey] || '').trim();
    if (!rawVal) return;

    const cats = [...editingMenu.categories];
    const item = { ...cats[catIndex].items[itemIndex] };
    const currentSubs = getItemSubAllergens(item, algId);
    const parts = rawVal.split(',').map((p) => p.trim()).filter(Boolean);
    const nextSubs = [...currentSubs];

    for (const part of parts) {
      if (!nextSubs.some((s) => s.toLowerCase() === part.toLowerCase())) {
        nextSubs.push(part);
      }
    }

    const nextMap: Record<string, string[]> =
      item.subAllergens && typeof item.subAllergens === 'object' && !Array.isArray(item.subAllergens)
        ? { ...item.subAllergens }
        : {};
    delete nextMap[algId as any];
    nextMap[String(algId)] = nextSubs;
    item.subAllergens = nextMap;

    cats[catIndex].items[itemIndex] = item;
    setEditingMenu({ ...editingMenu, categories: cats });
    setCustomSubInputs((prev) => ({ ...prev, [inputKey]: '' }));
  };

  const addExtraToItem = (catIndex: number, itemIndex: number) => {
    const cats = [...editingMenu.categories];
    const item = cats[catIndex].items[itemIndex];
    if (!item.extras) item.extras = [];
    item.extras.push({ id: 'ex_' + Date.now(), name: '+ Tartufo fresco a consumo', price: '€2,5/g', description: 'in base alla disponibilità del mercato' });
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const updateExtra = (catIndex: number, itemIndex: number, extraIndex: number, field: string, value: string) => {
    const cats = [...editingMenu.categories];
    cats[catIndex].items[itemIndex].extras[extraIndex][field] = value;
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const removeExtra = (catIndex: number, itemIndex: number, extraIndex: number) => {
    const cats = [...editingMenu.categories];
    cats[catIndex].items[itemIndex].extras = cats[catIndex].items[itemIndex].extras.filter((_: any, i: number) => i !== extraIndex);
    setEditingMenu({ ...editingMenu, categories: cats });
  };

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedEmbed(key);
    setTimeout(() => setCopiedEmbed(null), 2500);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fcfbf9]">
        <div className="text-center">
          <RefreshCw className="w-10 h-10 animate-spin text-[#27684a] mx-auto mb-4" />
          <h2 className="text-xl font-serif text-[#27684a]">Caricamento Menù Ristorante La Pinetina...</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#fcfbf9] text-[#111827] selection:bg-[#27684a]/20 selection:text-[#27684a]">
      {/* Luxury Header (hidden in embed mode) */}
      {!isEmbed && (
        <header className={`bg-white/95 backdrop-blur-md border-b border-stone-200/80 z-30 shadow-xs ${activeTab === 'admin' ? 'sticky top-0' : 'relative'}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-24 flex items-center justify-between">
            <div className="flex items-center space-x-4 cursor-pointer group" onClick={() => setActiveTab('frontend')}>
              <img 
                src="https://ristorantelapinetina.it/wp-content/uploads/2026/05/Logo_Green-V.1.svg" 
                alt="Ristorante La Pinetina" 
                className="h-14 w-auto object-contain transition group-hover:scale-105"
              />
              <div className="hidden sm:block">
                <span className="text-[11px] uppercase tracking-[0.25em] text-[#27684a] font-bold block">Ristorante</span>
                <span className="text-2xl font-serif font-bold text-stone-900 tracking-wide">La Pinetina</span>
              </div>
            </div>

          <div className="hidden md:flex items-center space-x-3">
            {/* Realizzato da ARI Media Group - Desktop */}
            <a
              href="https://www.arimediagroup.it/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-2.5 px-3.5 py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 transition group shadow-2xs hover:shadow-xs"
              title="Realizzato da: ARI Media Group - Visita il sito"
            >
              <div className="flex flex-col text-right">
                <span className="text-[9px] uppercase tracking-wider text-stone-400 font-bold leading-tight">Realizzato da:</span>
                <span className="text-xs font-bold text-stone-800 group-hover:text-[#27684a] transition">ARI Media Group</span>
              </div>
              <div className="h-7 px-1.5 py-0.5 bg-white rounded-md border border-stone-200/90 flex items-center justify-center">
                <img 
                  src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                  alt="ARI Media Group Logo" 
                  className="h-5 w-auto object-contain"
                />
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#27684a] transition" />
            </a>

            <button
              onClick={() => setShowAllergensModal(true)}
              className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-medium transition border border-stone-200/60 shadow-xs"
            >
              <BookOpen className="w-4 h-4 text-[#27684a]" />
              <span>Tabella Allergeni UE</span>
            </button>

            <button
              onClick={() => setActiveTab(activeTab === 'frontend' ? 'admin' : 'frontend')}
              className={`flex items-center space-x-2 px-6 py-3 rounded-xl text-sm font-semibold transition shadow-md ${
                activeTab === 'admin' 
                  ? 'bg-stone-900 text-white hover:bg-stone-800' 
                  : 'bg-[#27684a] text-white hover:bg-[#1e5239]'
              }`}
            >
              {activeTab === 'frontend' ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Area Riservata Gestore</span>
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4" />
                  <span>Visualizza Menù Pubblico</span>
                </>
              )}
            </button>
          </div>

          <div className="flex md:hidden items-center space-x-2">
            {/* Realizzato da ARI Media Group - Mobile Header Mini Badge */}
            <a
              href="https://www.arimediagroup.it/"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center space-x-1.5 p-1.5 rounded-xl bg-stone-50 border border-stone-200"
              title="Realizzato da: ARI Media Group"
            >
              <div className="h-7 px-1.5 py-0.5 bg-white rounded border border-stone-200 flex items-center justify-center">
                <img 
                  src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                  alt="ARI Media Group" 
                  className="h-4.5 w-auto object-contain"
                />
              </div>
            </a>

            <button
              onClick={() => setShowAllergensModal(true)}
              className="p-2.5 rounded-xl bg-stone-100 text-stone-700"
              title="Allergeni"
            >
              <BookOpen className="w-5 h-5 text-[#27684a]" />
            </button>
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2.5 rounded-xl bg-stone-100 text-stone-700"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <MenuIcon className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-stone-200 px-4 py-4 space-y-3">
            {/* Mobile Sponsor Link */}
            <div className="bg-stone-50 border border-stone-200 rounded-2xl p-3 space-y-2.5">
              <a
                href="https://www.arimediagroup.it/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full flex items-center justify-between transition group"
              >
                <div className="flex items-center space-x-3">
                  <div className="h-9 px-2.5 py-1 bg-white rounded-lg border border-stone-200 flex items-center justify-center">
                    <img 
                      src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                      alt="ARI Media Group Logo" 
                      className="h-6 w-auto object-contain"
                    />
                  </div>
                  <div className="text-left">
                    <span className="text-[10px] uppercase tracking-wider text-stone-400 font-bold block">Realizzato da:</span>
                    <span className="text-xs font-bold text-stone-800 group-hover:text-[#27684a]">ARI Media Group</span>
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-stone-400 group-hover:text-[#27684a]" />
              </a>

              {/* Mobile Social Links */}
              <div className="flex items-center justify-between pt-2 border-t border-stone-200/80">
                <span className="text-[10px] text-stone-400 font-semibold uppercase tracking-wider">Social:</span>
                <div className="flex items-center space-x-2">
                  <a
                    href="https://www.facebook.com/arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white hover:bg-[#1877F2]/10 text-stone-600 hover:text-[#1877F2] transition border border-stone-200"
                    title="Facebook"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                    </svg>
                  </a>
                  <a
                    href="https://www.tiktok.com/@arimediagroup?lang=it-IT"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white hover:bg-stone-200 text-stone-600 hover:text-black transition border border-stone-200"
                    title="TikTok"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/>
                    </svg>
                  </a>
                  <a
                    href="https://www.instagram.com/arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white hover:bg-[#E4405F]/10 text-stone-600 hover:text-[#E4405F] transition border border-stone-200"
                    title="Instagram"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                    </svg>
                  </a>
                </div>
              </div>
            </div>

            <button
              onClick={() => { setActiveTab(activeTab === 'frontend' ? 'admin' : 'frontend'); setMobileMenuOpen(false); }}
              className="w-full py-3 bg-[#27684a] text-white rounded-xl text-sm font-semibold flex items-center justify-center space-x-2 shadow-sm"
            >
              {activeTab === 'frontend' ? <Lock className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              <span>{activeTab === 'frontend' ? 'Area Riservata Gestore' : 'Visualizza Menù Pubblico'}</span>
            </button>
          </div>
        )}
      </header>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'frontend' ? (
          <div 
            className="pinetina-menu-frontend-bg min-h-screen"
            style={{
              backgroundImage: 'url(https://ristorantelapinetina.it/wp-content/uploads/2026/05/La-Pinetina_15.jpg)',
              backgroundPosition: 'center center',
              backgroundSize: 'contain',
              backgroundAttachment: 'fixed',
              backgroundRepeat: 'repeat',
              position: 'relative',
              paddingTop: '4%',
              paddingBottom: '4%',
            }}
          >
            <div className="relative z-10">
            {!isEmbed && (
              <div className="max-w-4xl mx-auto px-4 mb-8">
                <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 md:p-8 shadow-xl border border-stone-200/80 text-center">
                  <span className="text-[#27684a] uppercase tracking-[0.2em] text-xs font-bold block mb-2">Esplora l'Eccellenza Culinaria</span>
                  <h2 className="text-3xl md:text-4xl font-serif font-bold text-stone-900 mb-6">Scegli il Menù Ufficiale</h2>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {menusData && Object.keys(menusData).filter(key => menusData[key].isActive !== false).map((key) => {
                      const m = menusData[key];
                      return (
                        <button
                          key={key}
                          onClick={() => setSelectedMenuType(key)}
                          className={`px-6 py-3 rounded-2xl text-sm font-semibold transition-all flex items-center space-x-2.5 shadow-xs cursor-pointer ${
                            selectedMenuType === key 
                              ? 'bg-[#27684a] text-white shadow-md scale-105 ring-2 ring-[#27684a]/30' 
                              : 'bg-stone-50 text-stone-700 hover:bg-stone-100 border border-stone-300'
                          }`}
                        >
                          {key === 'vini' ? (
                            <Wine className="w-4 h-4" />
                          ) : key === 'business_lunch' ? (
                            <Briefcase className="w-4 h-4" />
                          ) : key === 'serata_bollito' ? (
                            <Sparkles className="w-4 h-4 text-amber-300" />
                          ) : (
                            <Utensils className="w-4 h-4" />
                          )}
                          <span>{m.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {currentMenu && currentMenu.isActive === false ? (
              <div className="max-w-2xl mx-auto my-12 px-6 py-12 bg-white/95 backdrop-blur-md rounded-3xl border border-stone-200 text-center shadow-xl">
                <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-4 border border-amber-200 shadow-xs">
                  <AlertTriangle className="w-8 h-8" />
                </div>
                <span className="text-xs uppercase tracking-widest text-[#27684a] font-bold block mb-2">Ristorante La Pinetina</span>
                <h2 className="text-3xl font-serif font-bold text-stone-900 mb-3">Menù Temporaneamente Disattivato</h2>
                <p className="text-stone-600 text-sm max-w-md mx-auto mb-6 leading-relaxed">
                  Il <strong>{currentMenu.title}</strong> è attualmente disattivato o in fase di revisione da parte della nostra cucina.
                </p>
                {menusData && Object.keys(menusData).some(k => menusData[k].isActive !== false) && (
                  <button
                    onClick={() => {
                      const firstActive = Object.keys(menusData).find(k => menusData[k].isActive !== false);
                      if (firstActive) setSelectedMenuType(firstActive);
                    }}
                    className="px-6 py-3 bg-[#27684a] hover:bg-[#1e5239] text-white rounded-xl font-semibold shadow-md transition cursor-pointer"
                  >
                    Visualizza i Menù Disponibili
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Hero Menù Card */}
                <div className="max-w-4xl mx-auto px-4 mb-6 sm:mb-8">
                  <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 sm:p-10 md:p-12 shadow-xl border border-stone-200/80 text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 right-0 h-1.5 bg-[#27684a]"></div>
                    <span className="text-[#27684a] uppercase tracking-[0.25em] text-xs font-bold block mb-2 sm:mb-3">Ristorante La Pinetina</span>
                    <h1 className="text-3xl sm:text-5xl md:text-6xl font-serif font-bold text-stone-900 mb-3 sm:mb-4 tracking-tight">
                      {currentMenu?.title}
                    </h1>
                    {currentMenu?.seoDescription && (
                      <p className="text-stone-600 text-sm sm:text-base md:text-lg max-w-2xl mx-auto leading-relaxed">{currentMenu.seoDescription}</p>
                    )}
                    {currentMenu?.subtitle && (
                      <div className="mt-4 inline-block bg-[#27684a]/10 text-[#27684a] font-semibold px-4 sm:px-5 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm border border-[#27684a]/20">
                        {currentMenu.subtitle}
                      </div>
                    )}

                    {/* Promo Banner Serata Bollito */}
                    {selectedMenuType === 'serata_bollito' && (
                      <div className="mt-6 max-w-xl mx-auto">
                        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/20 to-amber-500/10 border border-amber-600/30 rounded-2xl p-4 sm:p-5 text-center">
                          <div className="inline-flex items-center space-x-1.5 text-xs font-bold text-amber-900 uppercase tracking-widest mb-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                            <span>Tutti i Giovedì a Cena</span>
                          </div>
                          <p className="font-serif text-lg sm:text-xl font-bold text-stone-900">
                            La Tradizione del Gran Carrello dei Bolliti
                          </p>
                          <p className="text-xs sm:text-sm text-stone-600 mt-1">
                            Mondeghino di benvenuto · Carrello bolliti misti · Salse & contorni caldi · Calice di vino a scelta
                          </p>
                          <div className="mt-3 inline-block bg-[#27684a] text-white font-bold text-xs sm:text-sm px-4 py-1.5 rounded-full shadow-xs">
                            40€ A Persona · Coperto e Acqua Inclusi
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Realizzato da ARI Media Group Hero Badge */}
                    <div className="mt-5 flex items-center justify-center">
                      <a
                        href="https://www.arimediagroup.it/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-2.5 px-4 py-1.5 rounded-full bg-stone-50 hover:bg-white border border-stone-200/90 shadow-2xs hover:shadow-md transition-all group"
                        title="Realizzato da: ARI Media Group - Visita il sito"
                      >
                        <span className="text-[11px] uppercase tracking-wider text-stone-500 font-semibold">Realizzato da:</span>
                        <div className="h-6 px-1.5 py-0.5 bg-white rounded border border-stone-200 flex items-center justify-center">
                          <img 
                            src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                            alt="ARI Media Group" 
                            className="h-4.5 w-auto object-contain"
                          />
                        </div>
                        <span className="text-xs font-bold text-stone-900 group-hover:text-[#27684a] transition">ARI Media Group</span>
                        <ExternalLink className="w-3 h-3 text-stone-400 group-hover:text-[#27684a] transition" />
                      </a>
                    </div>

                    <div className="w-20 sm:w-24 h-1 bg-[#27684a] mx-auto mt-4 sm:mt-6 rounded-full"></div>
                  </div>
                </div>

                {/* Indice Portate Sticky Bar (Sempre visibile allo scroll, ottimizzato per mobile & desktop) */}
                <div className="sticky top-0 z-40 w-full py-2 px-2 sm:px-4 mb-6 sm:mb-8">
                  <div className="max-w-4xl mx-auto bg-white/95 backdrop-blur-md border border-stone-200/90 rounded-2xl shadow-lg shadow-stone-900/5 px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center space-x-2">
                    
                    {/* Left Indicator Label */}
                    <div className="flex items-center space-x-1.5 text-xs uppercase tracking-wider text-[#27684a] font-bold shrink-0 pl-1 pr-2.5 border-r border-stone-200">
                      <Utensils className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Indice Portate</span>
                      <span className="sm:hidden text-[11px]">Portate</span>
                    </div>

                    {/* Scroll Left Button */}
                    <button 
                      type="button"
                      onClick={() => scrollCategoryNav('left')}
                      className="hidden sm:flex p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 shrink-0 cursor-pointer transition"
                      title="Scorri portate a sinistra"
                      aria-label="Scorri a sinistra"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>

                    {/* Horizontal Scrollable Categories Container */}
                    <div 
                      ref={categoryNavRef}
                      className="flex-1 flex items-center space-x-2 overflow-x-auto no-scrollbar scroll-smooth py-0.5 px-0.5"
                    >
                      {currentMenu?.categories?.map((cat: any) => {
                        const isActive = activeCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            data-cat-id={cat.id}
                            onClick={() => scrollToCategory(cat.id)}
                            className={`text-xs sm:text-sm font-medium whitespace-nowrap px-3.5 py-1.5 sm:py-2 rounded-xl transition-all cursor-pointer flex items-center shrink-0 border ${
                              isActive 
                                ? 'bg-[#27684a] text-white shadow-md border-[#27684a] font-semibold scale-[1.02]' 
                                : 'bg-stone-50 text-stone-700 hover:bg-stone-100 hover:text-stone-900 border-stone-200/90'
                            }`}
                          >
                            <span>{cat.name}</span>
                            {cat.items && cat.items.length > 0 && (
                              <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                                isActive ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-600'
                              }`}>
                                {cat.items.length}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {/* Scroll Right Button */}
                    <button 
                      type="button"
                      onClick={() => scrollCategoryNav('right')}
                      className="hidden sm:flex p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 shrink-0 cursor-pointer transition"
                      title="Scorri portate a destra"
                      aria-label="Scorri a destra"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>

                    {/* Quick Action: Allergeni */}
                    <button
                      type="button"
                      onClick={() => setShowAllergensModal(true)}
                      className="hidden md:flex items-center space-x-1 text-xs font-semibold text-stone-600 hover:text-[#27684a] px-2.5 py-1.5 sm:py-2 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200 shrink-0 cursor-pointer transition"
                      title="Consulta Tabella Allergeni UE"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-[#27684a]" />
                      <span className="hidden lg:inline">Allergeni</span>
                    </button>
                  </div>
                </div>

                <div className="max-w-4xl mx-auto px-4">
                  <div className="space-y-12 sm:space-y-16">
                {currentMenu?.categories?.map((cat: any) => (
                  <div 
                    key={cat.id} 
                    id={`cat-${cat.id}`} 
                    className="bg-white rounded-3xl p-6 sm:p-8 md:p-10 shadow-lg shadow-stone-200/50 border border-stone-200/80 relative overflow-hidden scroll-mt-24 md:scroll-mt-28 transition hover:shadow-xl"
                  >
                    <div className="absolute top-0 left-0 w-2.5 h-full bg-[#27684a]"></div>
                    <div className="border-b border-stone-100 pb-5 mb-8">
                      <h2 className="text-3xl font-serif font-bold text-[#27684a]">
                        {cat.name}
                      </h2>
                      {cat.description && (
                        <p className="text-stone-600 text-sm md:text-base mt-2 leading-relaxed">{cat.description}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-6">
                      {cat.items?.map((item: any) => (
                        <div 
                          key={item.id} 
                          className="flex flex-col md:flex-row md:items-baseline justify-between p-5 rounded-2xl transition border bg-stone-50/60 border-stone-200/60 hover:bg-white hover:border-stone-300"
                        >
                          <div className="pr-4 flex-1 mb-3 md:mb-0">
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                              <h3 className="text-xl md:text-2xl font-serif font-bold text-stone-900">
                                {item.name}
                              </h3>
                            </div>
                            {item.description && (
                              <p className="text-stone-600 text-sm md:text-base leading-relaxed mb-2">
                                {item.description}
                              </p>
                            )}

                            {item.extras && item.extras.length > 0 && (
                              <div className="space-y-1 my-2 bg-white/80 p-3 rounded-xl border border-amber-200">
                                {item.extras.map((ex: any) => (
                                  <div key={ex.id} className="text-xs md:text-sm text-[#27684a] font-medium flex items-center justify-between">
                                    <span>✨ {ex.name} <strong className="text-stone-900">{ex.price}</strong></span>
                                    {ex.description && <span className="text-stone-500 italic text-xs">({ex.description})</span>}
                                  </div>
                                ))}
                              </div>
                            )}

                            {item.allergens && item.allergens.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <span className="text-xs text-stone-400 font-medium">Allergeni:</span>
                                {item.allergens.map((algId: number) => {
                                  const subs = getItemSubAllergens(item, algId);
                                  const algInfo = allergensList.find((a) => a.id === algId);
                                  const algLabel = algInfo ? algInfo.name : `Allergene ${algId}`;
                                  const tooltip = subs.length > 0 ? `${algLabel} — Specifiche: ${subs.join(', ')}` : algLabel;
                                  return (
                                    <button
                                      key={algId}
                                      type="button"
                                      onClick={() => setShowAllergensModal(true)}
                                      title={tooltip}
                                      className="text-xs bg-white text-stone-700 font-bold px-2.5 py-0.5 rounded-md border border-stone-300 shadow-2xs hover:border-[#27684a]/50 hover:text-[#27684a] transition text-left cursor-pointer"
                                    >
                                      <span>N. {algId}</span>
                                      {subs.length > 0 && (
                                        <span className="font-medium text-stone-500 ml-1">
                                          ({subs.join(', ')})
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          <div className="text-xl md:text-3xl font-serif font-bold text-[#27684a] shrink-0 text-right">
                            {item.price ? (
                              item.price === 'Incluso' ? (
                                <span className="inline-flex items-center text-xs font-sans font-bold bg-[#27684a]/10 text-[#27684a] px-3 py-1 rounded-full border border-[#27684a]/20 uppercase tracking-wide">
                                  Incluso nel menù
                                </span>
                              ) : isNaN(Number(item.price)) ? (
                                item.price
                              ) : (
                                `€${item.price}`
                              )
                            ) : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Dedicated Showcase Sponsor Banner */}
              <div className="mt-14 bg-gradient-to-br from-white via-stone-50 to-emerald-50/40 border border-stone-200/90 rounded-3xl p-6 sm:p-8 md:p-10 shadow-lg relative overflow-hidden">
                <div className="absolute top-0 right-0 w-40 h-40 bg-[#27684a]/5 rounded-bl-full pointer-events-none"></div>
                <div className="flex flex-col lg:flex-row items-center justify-between gap-6 relative z-10">
                  <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left space-y-4 sm:space-y-0 sm:space-x-6">
                    <a 
                      href="https://www.arimediagroup.it/" 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="p-3.5 bg-white rounded-2xl border border-stone-200 shadow-sm hover:shadow-md transition shrink-0 group block"
                      title="ARI Media Group - Visita il sito web"
                    >
                      <img 
                        src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                        alt="ARI Media Group Logo" 
                        className="h-10 sm:h-12 w-auto object-contain group-hover:scale-105 transition"
                      />
                    </a>
                    <div>
                      <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full bg-[#27684a]/10 text-[#27684a] text-[11px] font-bold uppercase tracking-wider mb-2">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Official Partner</span>
                      </div>
                      <h3 className="font-serif text-2xl sm:text-3xl font-bold text-stone-900">
                        Realizzato da: ARI Media Group
                      </h3>
                      <p className="text-sm sm:text-base font-medium text-stone-600 mt-1">
                        Agenzia di comunicazione
                      </p>
                      
                      {/* Social Links for ARI Media Group */}
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-3">
                        <span className="text-xs font-semibold text-stone-400 mr-1">Canali Ufficiali:</span>
                        
                        {/* Facebook */}
                        <a
                          href="https://www.facebook.com/arimediagroup.it/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-[#1877F2] hover:border-[#1877F2]/40 hover:bg-[#1877F2]/5 shadow-2xs transition text-xs font-semibold"
                          title="ARI Media Group su Facebook"
                        >
                          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                            <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                          </svg>
                          <span>Facebook</span>
                        </a>

                        {/* TikTok */}
                        <a
                          href="https://www.tiktok.com/@arimediagroup?lang=it-IT"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-black hover:border-stone-400 hover:bg-stone-100 shadow-2xs transition text-xs font-semibold"
                          title="ARI Media Group su TikTok"
                        >
                          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                            <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/>
                          </svg>
                          <span>TikTok</span>
                        </a>

                        {/* Instagram */}
                        <a
                          href="https://www.instagram.com/arimediagroup.it/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-[#E4405F] hover:border-[#E4405F]/40 hover:bg-[#E4405F]/5 shadow-2xs transition text-xs font-semibold"
                          title="ARI Media Group su Instagram"
                        >
                          <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                            <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                          </svg>
                          <span>Instagram</span>
                        </a>
                      </div>
                    </div>
                  </div>
                  
                  <a
                    href="https://www.arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-2 px-6 py-3.5 rounded-xl bg-[#27684a] hover:bg-[#1e5239] text-white text-sm font-semibold shadow-md hover:shadow-lg transition shrink-0 cursor-pointer"
                  >
                    <span>Visita arimediagroup.it</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              </div>

              <div className="mt-8 bg-white border border-stone-300/80 rounded-3xl p-8 shadow-sm text-sm text-stone-600 leading-relaxed">
                <div className="flex items-start space-x-3">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-800 shrink-0 mt-1">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-3 flex-1">
                    <h4 className="font-serif text-lg font-bold text-stone-900 mb-1">Note sulla sicurezza alimentare e allergeni</h4>
                    <p className="text-stone-600 text-sm leading-relaxed">
                      Informiamo la gentile clientela che nelle preparazioni sono presenti ingredienti che possono causare allergie e/o intolleranze alimentari. Il foglio allergeni è possibile consultarlo presso la cassa del ristorante, tramite il pulsante sottostante o su richiesta al personale di sala.
                    </p>
                    <div className="text-xs text-stone-500 bg-stone-50 p-4 rounded-xl border border-stone-200/80 space-y-1.5">
                      <p><strong>(*)</strong> Indica un prodotto surgelato all'origine.</p>
                      <p><strong>(**)</strong> Indica che l'alimento è stato sottoposto ad abbattimento rapido, congelato presso la nostra cucina al fine di garantire qualità e sicurezza, conforme alla normativa vigente.</p>
                      <p><strong>(***)</strong> Il pesce destinato ad essere consumato crudo è sottoposto a trattamento di bonifica preventiva.</p>
                    </div>
                    <button
                      onClick={() => setShowAllergensModal(true)}
                      className="inline-flex items-center space-x-2 text-sm font-semibold text-[#27684a] hover:underline pt-1"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>Apri Tabella Completa 14 Allergeni UE</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Frontend Footer with Official Sponsor Notice & Socials */}
              <footer className="mt-14 pt-8 pb-14 border-t border-white/20 text-center text-xs text-white">
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 mb-3">
                  <span className="font-serif font-bold text-white text-base tracking-wide">Ristorante La Pinetina</span>
                  <span className="hidden sm:inline text-white/70">•</span>
                  <span className="text-white font-medium">Menù Digitale Ufficiale</span>
                  <span className="hidden sm:inline text-white/70">•</span>
                  <a 
                    href="https://www.arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center space-x-2 text-white hover:text-white/80 font-bold transition group"
                    title="Visita ARI Media Group"
                  >
                    <span>Realizzato da: ARI Media Group</span>
                    <div className="h-5 px-1.5 py-0.5 bg-white rounded border border-white/40 shadow-xs inline-flex items-center">
                      <img 
                        src="https://www.arimediagroup.it/wp-content/uploads/2020/11/AriMediaGroup_Logo.png" 
                        alt="ARI Media Group" 
                        className="h-3.5 w-auto object-contain"
                      />
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-white" />
                  </a>
                </div>

                {/* ARI Social Links in Footer */}
                <div className="flex items-center justify-center space-x-2.5 mb-4">
                  <span className="text-[11px] text-white uppercase tracking-wider font-bold">Segui ARI:</span>
                  <a
                    href="https://www.facebook.com/arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition border border-white/30"
                    title="Facebook - ARI Media Group"
                    aria-label="Facebook"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                    </svg>
                  </a>

                  <a
                    href="https://www.tiktok.com/@arimediagroup?lang=it-IT"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition border border-white/30"
                    title="TikTok - ARI Media Group"
                    aria-label="TikTok"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1z"/>
                    </svg>
                  </a>

                  <a
                    href="https://www.instagram.com/arimediagroup.it/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition border border-white/30"
                    title="Instagram - ARI Media Group"
                    aria-label="Instagram"
                  >
                    <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
                    </svg>
                  </a>
                </div>

                <p className="text-white text-xs font-normal">
                  Tutti i diritti riservati © {new Date().getFullYear()} Ristorante La Pinetina & ARI Media Group
                </p>
              </footer>
              </div>
            </>
          )}
            </div>
        </div>
      ) : (
          /* Admin Backend */
          <div className="max-w-6xl mx-auto px-4 py-12">
            {!isAdminLoggedIn ? (
              <div className="max-w-md mx-auto bg-white rounded-3xl shadow-2xl border border-stone-200 p-8 md:p-10">
                {authStep === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-6">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-[#27684a]/10 text-[#27684a] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#27684a]/20">
                        <Lock className="w-8 h-8" />
                      </div>
                      <h2 className="text-3xl font-serif font-bold text-stone-900">Area Riservata</h2>
                      <p className="text-stone-500 text-sm mt-1">Autenticazione Gestore Ristorante La Pinetina</p>
                    </div>

                    {authError && (
                      <div className="bg-red-50 text-red-700 p-4 rounded-xl text-sm flex items-center space-x-2 border border-red-200">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span>{authError}</span>
                      </div>
                    )}

                    <div>
                      <label htmlFor="admin-username" className="block text-sm font-semibold text-stone-700 mb-1.5">
                        Username o Email Gestore
                      </label>
                      <input 
                        id="admin-username"
                        name="username"
                        type="text" 
                        autoComplete="username"
                        value={loginUsername} 
                        onChange={(e) => setLoginUsername(e.target.value)}
                        placeholder="Inserisci username o email"
                        className="w-full px-4 py-3 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a] bg-stone-50/50 text-stone-900 transition"
                        required
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <label htmlFor="admin-password" className="block text-sm font-semibold text-stone-700">
                          Password
                        </label>
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword(!showLoginPassword)}
                          className="text-xs text-[#27684a] hover:underline flex items-center space-x-1 cursor-pointer"
                        >
                          {showLoginPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>{showLoginPassword ? 'Nascondi' : 'Mostra password'}</span>
                        </button>
                      </div>
                      <div className="relative">
                        <input 
                          id="admin-password"
                          name="password"
                          type={showLoginPassword ? 'text' : 'password'} 
                          autoComplete="current-password"
                          value={loginPassword} 
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Inserisci la tua password"
                          className="w-full px-4 py-3 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a] bg-stone-50/50 text-stone-900 transition"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 bg-[#27684a] hover:bg-[#1e5239] text-white font-semibold rounded-xl shadow-lg transition flex items-center justify-center space-x-2"
                    >
                      <ShieldCheck className="w-5 h-5" />
                      <span>Procedi a Verifica 2FA (Email)</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerify2FA} className="space-y-6">
                    <div className="text-center mb-8">
                      <div className="w-16 h-16 bg-[#27684a]/10 text-[#27684a] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#27684a]/20">
                        <Mail className="w-8 h-8" />
                      </div>
                      <h2 className="text-3xl font-serif font-bold text-stone-900">Verifica 2FA</h2>
                      <p className="text-stone-500 text-sm mt-1">
                        Codice inviato via e-mail a <strong className="text-stone-800">{twoFactorEmail || 'la tua email aziendale'}</strong>
                      </p>
                    </div>

                    <div className="bg-emerald-50 border border-emerald-200 text-[#27684a] p-4 rounded-xl text-sm flex items-center space-x-2">
                      <Mail className="w-5 h-5 shrink-0" />
                      <span>Il codice a 6 cifre è stato inviato via e-mail protetta (SMTP). Inseriscilo qui sotto per accedere.</span>
                    </div>

                    {authError && (
                      <div className="bg-red-50 text-red-700 p-4 rounded-xl text-sm flex items-center space-x-2 border border-red-200">
                        <AlertCircle className="w-5 h-5 shrink-0" />
                        <span>{authError}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-semibold text-stone-700 mb-1.5">Codice a 6 cifre</label>
                      <input 
                        type="text" 
                        maxLength={6}
                        value={twoFactorCode} 
                        onChange={(e) => setTwoFactorCode(e.target.value)}
                        placeholder="123456"
                        className="w-full text-center tracking-[0.25em] text-3xl font-bold px-4 py-3.5 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a]"
                        required
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3.5 bg-[#27684a] hover:bg-[#1e5239] text-white font-semibold rounded-xl shadow-lg transition flex items-center justify-center space-x-2"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Verifica Codice e Accedi</span>
                    </button>
                  </form>
                )}
              </div>
            ) : (
              /* Admin Dashboard */
              <div className="space-y-8">
                <div className="bg-white rounded-3xl p-8 shadow-sm border border-stone-200 flex flex-col md:flex-row justify-between items-center gap-6">
                  <div>
                    <span className="text-xs uppercase tracking-widest text-[#27684a] font-bold block mb-1">Pannello di Controllo Ufficiale</span>
                    <h1 className="text-3xl md:text-4xl font-serif font-bold text-stone-900">Gestione Ristorante La Pinetina</h1>
                    <p className="text-stone-500 text-sm mt-1">Trascina i prodotti per riordinarli e gestisci i listini ufficiali.</p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <button 
                      onClick={handleLogout}
                      className="px-5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 text-sm font-semibold rounded-xl flex items-center space-x-2 transition cursor-pointer"
                      title="Disconnetti sessione gestore"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Esci</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-stone-100 p-2 rounded-2xl">
                  <button
                    onClick={() => setAdminSection('menus')}
                    className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center space-x-1.5 cursor-pointer ${adminSection === 'menus' ? 'bg-[#27684a] text-white shadow-md' : 'text-stone-700 hover:bg-white/60'}`}
                  >
                    <Utensils className="w-4 h-4" />
                    <span>Modifica Menù</span>
                  </button>
                  <button
                    onClick={() => setAdminSection('new_menu')}
                    className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center space-x-1.5 cursor-pointer ${adminSection === 'new_menu' ? 'bg-[#27684a] text-white shadow-md' : 'text-stone-700 hover:bg-white/60'}`}
                  >
                    <Plus className="w-4 h-4" />
                    <span>Crea Menù</span>
                  </button>
                  <button
                    onClick={() => setAdminSection('embeds')}
                    className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center space-x-1.5 cursor-pointer ${adminSection === 'embeds' ? 'bg-[#27684a] text-white shadow-md' : 'text-stone-700 hover:bg-white/60'}`}
                  >
                    <Code className="w-4 h-4" />
                    <span>Incorpora & SEO</span>
                  </button>
                  <button
                    onClick={() => setAdminSection('users')}
                    className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-semibold transition flex items-center justify-center space-x-1.5 cursor-pointer ${adminSection === 'users' ? 'bg-[#27684a] text-white shadow-md' : 'text-stone-700 hover:bg-white/60'}`}
                  >
                    <Users className="w-4 h-4" />
                    <span>Utenti</span>
                  </button>
                </div>

                {adminSection === 'menus' && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="bg-white rounded-3xl p-8 shadow-sm border border-stone-200 space-y-6">
                      <h3 className="font-serif text-2xl font-bold text-stone-900">Seleziona Menù</h3>
                      <div className="space-y-3">
                        {menusData && Object.keys(menusData).map((key) => {
                          const m = menusData[key];
                          const isActive = m.isActive !== false;
                          return (
                            <button
                              key={key}
                              onClick={() => { setSelectedMenuType(key); setEditingMenu(JSON.parse(JSON.stringify(m))); }}
                              className={`w-full text-left px-5 py-4 rounded-2xl font-semibold transition flex items-center justify-between ${
                                selectedMenuType === key 
                                  ? 'bg-[#27684a] text-white shadow-md' 
                                  : 'bg-stone-50 text-stone-700 hover:bg-stone-100 border border-stone-200/80'
                              }`}
                            >
                              <div className="flex items-center space-x-2.5">
                                <span className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-400' : 'bg-stone-300'}`}></span>
                                <span className="text-sm font-semibold">{m.title}</span>
                              </div>
                              <span className={`text-[11px] px-2.5 py-0.5 rounded-md font-medium ${
                                selectedMenuType === key 
                                  ? 'bg-white/20 text-white' 
                                  : isActive 
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                                    : 'bg-stone-200 text-stone-600'
                              }`}>
                                {isActive ? 'Attivo' : 'Disattivato'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="lg:col-span-2 bg-white rounded-3xl p-8 shadow-sm border border-stone-200 space-y-8">
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-stone-100 pb-6 gap-4">
                        <div>
                          <h3 className="font-serif text-3xl font-bold text-stone-900">Modifica {editingMenu?.title}</h3>
                          <p className="text-stone-500 text-xs mt-1">Gestisci portate, categorie, piatti, allergeni ed extra.</p>
                        </div>
                        <button
                          onClick={handleSaveMenuChanges}
                          className="px-6 py-3 bg-[#27684a] hover:bg-[#1e5239] text-white font-semibold rounded-xl shadow-md transition flex items-center space-x-2 shrink-0"
                        >
                          <Check className="w-4 h-4" />
                          <span>Salva sul Database</span>
                        </button>
                      </div>

                      {/* Menu Status (Active/Inactive) & Actions */}
                      <div className="bg-stone-50 p-6 rounded-2xl border border-stone-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="flex items-center space-x-3.5">
                          <div className={`w-4 h-4 rounded-full ${editingMenu?.isActive !== false ? 'bg-emerald-500 ring-4 ring-emerald-100' : 'bg-stone-400'}`} />
                          <div>
                            <span className="font-bold text-stone-900 text-sm block">
                              Stato Menù: {editingMenu?.isActive !== false ? 'ATTIVO (Visibile al pubblico)' : 'DISATTIVATO (Nascosto al pubblico)'}
                            </span>
                            <span className="text-xs text-stone-500 block mt-0.5">
                              {editingMenu?.isActive !== false 
                                ? 'Visibile sulla barra dei menù e accessibile dagli ospiti.' 
                                : 'Nascosto ai visitatori. I clienti vedranno l\'avviso di menù in aggiornamento.'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center space-x-3 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => setEditingMenu({ ...editingMenu, isActive: editingMenu?.isActive === false ? true : false })}
                            className={`px-4 py-2.5 rounded-xl font-semibold text-xs transition border flex items-center space-x-2 ${
                              editingMenu?.isActive === false
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600 shadow-xs'
                                : 'bg-white hover:bg-stone-100 text-stone-700 border-stone-300'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{editingMenu?.isActive === false ? 'Attiva Menù' : 'Disattiva Menù'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handleDeleteMenu}
                            className="px-4 py-2.5 rounded-xl font-semibold text-xs bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition flex items-center space-x-2"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Elimina Menù</span>
                          </button>
                        </div>
                      </div>

                      {/* Menu Info & Included Description */}
                      <div className="bg-stone-50 p-6 rounded-2xl border border-stone-200 space-y-4">
                        <div className="flex items-center space-x-2 text-stone-800 font-semibold text-sm">
                          <Settings className="w-4 h-4 text-[#27684a]" />
                          <span>Dettagli e Note Incluse del Menù</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">Titolo Menù</label>
                            <input
                              type="text"
                              value={editingMenu?.title || ''}
                              onChange={(e) => setEditingMenu({ ...editingMenu, title: e.target.value })}
                              className="w-full bg-white px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-semibold outline-none focus:ring-2 focus:ring-[#27684a]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">Cosa c'è incluso (es. INCLUSI coperto, acqua e caffè)</label>
                            <input
                              type="text"
                              placeholder="es. INCLUSI coperto, acqua e caffè"
                              value={editingMenu?.subtitle || ''}
                              onChange={(e) => setEditingMenu({ ...editingMenu, subtitle: e.target.value })}
                              className="w-full bg-white px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-semibold outline-none focus:ring-2 focus:ring-[#27684a]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-stone-600 mb-1">Descrizione del Menù (SEO)</label>
                          <textarea
                            rows={2}
                            value={editingMenu?.seoDescription || ''}
                            onChange={(e) => setEditingMenu({ ...editingMenu, seoDescription: e.target.value })}
                            className="w-full bg-white px-4 py-2 rounded-xl border border-stone-300 text-sm outline-none focus:ring-2 focus:ring-[#27684a]"
                            placeholder="Descrizione visibile per i clienti e i motori di ricerca..."
                          />
                        </div>
                      </div>

                      {/* Categories Management Header */}
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pt-4 border-t border-stone-200">
                        <div>
                          <h4 className="font-serif text-2xl font-bold text-stone-900 flex items-center space-x-2">
                            <Layers className="w-5 h-5 text-[#27684a]" />
                            <span>Portate e Categorie del Menù ({editingMenu?.categories?.length || 0})</span>
                          </h4>
                          <p className="text-xs text-stone-500">Aggiungi nuove portate o categorie (es. Antipasti, Primi, Secondi) e organizza i piatti all'interno.</p>
                        </div>
                        <button
                          type="button"
                          onClick={handleAddCategory}
                          className="px-4 py-2.5 bg-[#27684a] hover:bg-[#1e5239] text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center space-x-2 shrink-0"
                        >
                          <PlusCircle className="w-4 h-4" />
                          <span>+ Aggiungi Nuova Categoria</span>
                        </button>
                      </div>

                      <div className="space-y-8">
                        {editingMenu?.categories?.map((cat: any, catIndex: number) => (
                          <div key={cat.id || catIndex} className="bg-stone-50/90 p-6 rounded-2xl border border-stone-200 space-y-5">
                            {/* Category Header with Title, Description, Reorder, and Delete */}
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-3 border-b border-stone-200">
                              <div className="flex items-center space-x-2 flex-1 w-full">
                                <span className="text-xs font-bold uppercase tracking-wider text-white bg-[#27684a] px-2.5 py-1 rounded-md shrink-0">
                                  Portata {catIndex + 1}
                                </span>
                                <input
                                  type="text"
                                  placeholder="Nome Categoria (es. Antipasti, Primi Piatti)"
                                  value={cat.name}
                                  onChange={(e) => {
                                    const cats = [...editingMenu.categories];
                                    cats[catIndex].name = e.target.value;
                                    setEditingMenu({ ...editingMenu, categories: cats });
                                  }}
                                  className="font-serif font-bold text-xl text-[#27684a] bg-white px-4 py-2 rounded-xl border border-stone-300 w-full outline-none shadow-2xs focus:ring-2 focus:ring-[#27684a]"
                                />
                              </div>

                              <div className="flex items-center space-x-2 self-end sm:self-center shrink-0">
                                <button
                                  type="button"
                                  title="Sposta Categoria Su"
                                  onClick={() => moveCategory(catIndex, 'up')}
                                  disabled={catIndex === 0}
                                  className="p-2 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 disabled:opacity-30 text-stone-700 transition"
                                >
                                  <ArrowUp className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Sposta Categoria Giù"
                                  onClick={() => moveCategory(catIndex, 'down')}
                                  disabled={catIndex === editingMenu.categories.length - 1}
                                  className="p-2 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 disabled:opacity-30 text-stone-700 transition"
                                >
                                  <ArrowDown className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Elimina questa Categoria"
                                  onClick={() => handleDeleteCategory(catIndex)}
                                  className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-600 transition flex items-center space-x-1"
                                >
                                  <Trash2 className="w-4 h-4" />
                                  <span className="text-xs font-semibold hidden sm:inline">Elimina Categoria</span>
                                </button>
                              </div>
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-stone-500 uppercase tracking-wider mb-1">
                                Descrizione o nota della portata (opzionale)
                              </label>
                              <input
                                type="text"
                                placeholder="es. Serviti con contorno di stagione e pane fatto in casa"
                                value={cat.description || ''}
                                onChange={(e) => {
                                  const cats = [...editingMenu.categories];
                                  cats[catIndex].description = e.target.value;
                                  setEditingMenu({ ...editingMenu, categories: cats });
                                }}
                                className="text-xs text-stone-700 bg-white px-4 py-2 rounded-xl border border-stone-200 w-full outline-none"
                              />
                            </div>

                            <div className="space-y-4">
                              {cat.items?.map((item: any, itemIndex: number) => (
                                <div 
                                  key={item.id || itemIndex} 
                                  draggable
                                  onDragStart={() => handleDragStart(catIndex, itemIndex)}
                                  onDragOver={handleDragOver}
                                  onDrop={() => handleDrop(catIndex, itemIndex)}
                                  className="bg-white p-5 rounded-2xl border border-stone-200 space-y-4 shadow-2xs cursor-move hover:border-[#27684a]/50 transition group"
                                >
                                  <div className="flex items-center space-x-3">
                                    <div className="text-stone-400 group-hover:text-[#27684a] cursor-grab active:cursor-grabbing">
                                      <GripVertical className="w-5 h-5" />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 flex-1">
                                      <div className="sm:col-span-3">
                                        <input
                                          type="text"
                                          placeholder="Nome piatto / bevanda"
                                          value={item.name}
                                          onChange={(e) => {
                                            const cats = [...editingMenu.categories];
                                            cats[catIndex].items[itemIndex].name = e.target.value;
                                            setEditingMenu({ ...editingMenu, categories: cats });
                                          }}
                                          className="w-full px-4 py-2.5 text-sm font-semibold rounded-xl border border-stone-300 outline-none"
                                        />
                                      </div>
                                      <div>
                                        <input
                                          type="text"
                                          placeholder="Prezzo (€)"
                                          value={item.price}
                                          onChange={(e) => {
                                            const cats = [...editingMenu.categories];
                                            cats[catIndex].items[itemIndex].price = e.target.value;
                                            setEditingMenu({ ...editingMenu, categories: cats });
                                          }}
                                          className="w-full px-4 py-2.5 text-sm font-bold text-[#27684a] rounded-xl border border-stone-300 outline-none"
                                        />
                                      </div>
                                    </div>
                                  </div>

                                  <div className="pl-8">
                                    <input
                                      type="text"
                                      placeholder="Descrizione / Ingredienti"
                                      value={item.description}
                                      onChange={(e) => {
                                        const cats = [...editingMenu.categories];
                                        cats[catIndex].items[itemIndex].description = e.target.value;
                                        setEditingMenu({ ...editingMenu, categories: cats });
                                      }}
                                      className="w-full px-4 py-2.5 text-xs text-stone-600 rounded-xl border border-stone-200 outline-none"
                                    />
                                  </div>

                                  <div className="pl-8 space-y-2 bg-amber-50/50 p-4 rounded-xl border border-amber-200/80">
                                    <div className="flex justify-between items-center">
                                      <span className="text-xs font-bold text-amber-900 flex items-center space-x-1">
                                        <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                                        <span>Extra Collegati (es. Tartufo fresco a consumo €2,5/g)</span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => addExtraToItem(catIndex, itemIndex)}
                                        className="text-xs bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 rounded-lg font-semibold flex items-center space-x-1"
                                      >
                                        <PlusCircle className="w-3.5 h-3.5" />
                                        <span>Aggiungi Extra</span>
                                      </button>
                                    </div>

                                    {item.extras && item.extras.map((ex: any, exIndex: number) => (
                                      <div key={ex.id || exIndex} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-white p-3 rounded-lg border border-amber-300 shadow-2xs">
                                        <input
                                          type="text"
                                          placeholder="Nome Extra"
                                          value={ex.name}
                                          onChange={(e) => updateExtra(catIndex, itemIndex, exIndex, 'name', e.target.value)}
                                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-300 outline-none"
                                        />
                                        <input
                                          type="text"
                                          placeholder="Prezzo"
                                          value={ex.price}
                                          onChange={(e) => updateExtra(catIndex, itemIndex, exIndex, 'price', e.target.value)}
                                          className="px-3 py-1.5 text-xs font-bold text-[#27684a] rounded-lg border border-stone-300 outline-none"
                                        />
                                        <div className="flex items-center space-x-2">
                                          <input
                                            type="text"
                                            placeholder="Nota"
                                            value={ex.description}
                                            onChange={(e) => updateExtra(catIndex, itemIndex, exIndex, 'description', e.target.value)}
                                            className="px-3 py-1.5 text-xs text-stone-600 rounded-lg border border-stone-300 outline-none flex-1"
                                          />
                                          <button
                                            type="button"
                                            onClick={() => removeExtra(catIndex, itemIndex, exIndex)}
                                            className="text-red-600 hover:text-red-800 p-1 rounded"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>

                                  <div className="pl-8 bg-stone-50 p-3.5 rounded-xl border border-stone-200 space-y-3">
                                    <div>
                                      <span className="text-xs font-bold text-stone-700 block mb-2">Seleziona Allergeni UE (1-14) per questo prodotto:</span>
                                      <div className="flex flex-wrap gap-1.5 p-1">
                                        {allergensList.map((alg) => {
                                          const isSelected = item.allergens && item.allergens.includes(alg.id);
                                          const selectedSubsCount = getItemSubAllergens(item, alg.id).length;
                                          return (
                                            <button
                                              key={alg.id}
                                              type="button"
                                              onClick={() => toggleItemAllergen(catIndex, itemIndex, alg.id)}
                                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg transition border ${
                                                isSelected 
                                                  ? 'bg-[#27684a] text-white border-[#27684a] shadow-2xs' 
                                                  : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                                              }`}
                                            >
                                              {alg.id}. {alg.name.replace(/^\d+\.\s*/, '').split('(')[0].trim().split(' ').slice(0, 3).join(' ')}
                                              {isSelected && selectedSubsCount > 0 ? ` (${selectedSubsCount})` : ''}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    </div>

                                    {item.allergens && item.allergens.length > 0 && (
                                      <div className="pt-2.5 border-t border-stone-200 space-y-2.5">
                                        <span className="text-[11px] font-bold text-[#27684a] uppercase tracking-wide block">
                                          Specifica Sotto-Allergeni (opzionale, per maggiore chiarezza):
                                        </span>
                                        <div className="space-y-2">
                                          {item.allergens.map((algId: number) => {
                                            const algInfo = allergensList.find((a) => a.id === algId);
                                            const predefinedSubs = algInfo?.subAllergens || [];
                                            const activeSubs = getItemSubAllergens(item, algId);
                                            const customSubs = activeSubs.filter(
                                              (s) => !predefinedSubs.some((p) => p.toLowerCase() === s.toLowerCase())
                                            );
                                            const inputKey = `${item.id || `${catIndex}_${itemIndex}`}_${algId}`;
                                            const algShortName = algInfo
                                              ? algInfo.name.replace(/^\d+\.\s*/, '').split('(')[0].trim()
                                              : `Allergene ${algId}`;

                                            return (
                                              <div
                                                key={algId}
                                                onMouseDown={(e) => e.stopPropagation()}
                                                className="bg-white p-2.5 rounded-lg border border-stone-200 space-y-2"
                                              >
                                                <div className="flex items-center justify-between gap-2">
                                                  <span className="text-[11px] font-bold text-stone-800">
                                                    N. {algId} · {algShortName}
                                                  </span>
                                                  {activeSubs.length > 0 && (
                                                    <span className="text-[10px] font-semibold text-[#27684a] bg-[#27684a]/10 px-2 py-0.5 rounded-full">
                                                      {activeSubs.join(', ')}
                                                    </span>
                                                  )}
                                                </div>

                                                {predefinedSubs.length > 0 && (
                                                  <div className="flex flex-wrap gap-1.5">
                                                    {predefinedSubs.map((sub) => {
                                                      const isSubSelected = activeSubs.some(
                                                        (s) => s.toLowerCase() === sub.toLowerCase()
                                                      );
                                                      return (
                                                        <button
                                                          key={sub}
                                                          type="button"
                                                          onClick={() => toggleItemSubAllergen(catIndex, itemIndex, algId, sub)}
                                                          className={`text-[11px] font-medium px-2 py-0.5 rounded-md border transition ${
                                                            isSubSelected
                                                              ? 'bg-emerald-700 text-white border-emerald-700'
                                                              : 'bg-stone-50 text-stone-700 border-stone-300 hover:bg-stone-100'
                                                          }`}
                                                        >
                                                          {isSubSelected ? '✓ ' : '+ '}
                                                          {sub}
                                                        </button>
                                                      );
                                                    })}
                                                  </div>
                                                )}

                                                {customSubs.length > 0 && (
                                                  <div className="flex flex-wrap gap-1.5">
                                                    {customSubs.map((sub) => (
                                                      <button
                                                        key={sub}
                                                        type="button"
                                                        onClick={() => toggleItemSubAllergen(catIndex, itemIndex, algId, sub)}
                                                        title="Rimuovi sotto-allergene personalizzato"
                                                        className="text-[11px] font-medium px-2 py-0.5 rounded-md border bg-emerald-700 text-white border-emerald-700 hover:bg-red-600 hover:border-red-600 transition"
                                                      >
                                                        {sub} ×
                                                      </button>
                                                    ))}
                                                  </div>
                                                )}

                                                <div className="flex items-center gap-1.5 pt-0.5">
                                                  <input
                                                    type="text"
                                                    placeholder="Altra specifica (es. spigola, noci pecan...)"
                                                    value={customSubInputs[inputKey] || ''}
                                                    onChange={(e) =>
                                                      setCustomSubInputs((prev) => ({
                                                        ...prev,
                                                        [inputKey]: e.target.value
                                                      }))
                                                    }
                                                    onKeyDown={(e) => {
                                                      if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        addCustomSubAllergen(catIndex, itemIndex, algId, inputKey);
                                                      }
                                                    }}
                                                    className="flex-1 px-2.5 py-1 text-[11px] text-stone-700 rounded-md border border-stone-300 outline-none focus:border-[#27684a]"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() => addCustomSubAllergen(catIndex, itemIndex, algId, inputKey)}
                                                    className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-stone-800 hover:bg-stone-900 text-white transition shrink-0"
                                                  >
                                                    + Aggiungi
                                                  </button>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  <div className="pl-8 flex flex-wrap items-center justify-between pt-2 border-t border-stone-100 gap-3">
                                    <label className="flex items-center space-x-2.5 cursor-pointer select-none">
                                      <input
                                        type="checkbox"
                                        checked={!!item.isFeatured}
                                        onChange={(e) => {
                                          const cats = [...editingMenu.categories];
                                          cats[catIndex].items[itemIndex].isFeatured = e.target.checked;
                                          setEditingMenu({ ...editingMenu, categories: cats });
                                        }}
                                        className="w-4 h-4 text-[#27684a] rounded focus:ring-[#27684a]"
                                      />
                                      <span className="text-xs font-bold text-stone-700 flex items-center space-x-1">
                                        <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                                        <span>Metti in Evidenza</span>
                                      </span>
                                    </label>

                                    <div className="flex items-center space-x-2">
                                      <button
                                        type="button"
                                        onClick={() => moveItem(catIndex, itemIndex, 'up')}
                                        disabled={itemIndex === 0}
                                        className="p-2 rounded-lg bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-stone-700 transition"
                                      >
                                        <ArrowUp className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => moveItem(catIndex, itemIndex, 'down')}
                                        disabled={itemIndex === cat.items.length - 1}
                                        className="p-2 rounded-lg bg-stone-100 hover:bg-stone-200 disabled:opacity-40 text-stone-700 transition"
                                      >
                                        <ArrowDown className="w-4 h-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const cats = [...editingMenu.categories];
                                          cats[catIndex].items = cats[catIndex].items.filter((_: any, i: number) => i !== itemIndex);
                                          setEditingMenu({ ...editingMenu, categories: cats });
                                        }}
                                        className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition ml-2"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              ))}

                              <button
                                onClick={() => {
                                  const cats = [...editingMenu.categories];
                                  if (!cats[catIndex].items) cats[catIndex].items = [];
                                  cats[catIndex].items.push({ id: 'item_' + Date.now(), name: '', description: '', price: '', allergens: [], extras: [], isFeatured: false });
                                  setEditingMenu({ ...editingMenu, categories: cats });
                                }}
                                className="w-full py-3 bg-white hover:bg-stone-100 border border-stone-300 text-[#27684a] font-semibold rounded-xl text-sm transition flex items-center justify-center space-x-2"
                              >
                                <Plus className="w-4 h-4" />
                                <span>Aggiungi Piatto in questa Categoria</span>
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Button to add another category at the bottom of the editor */}
                        <button
                          type="button"
                          onClick={handleAddCategory}
                          className="w-full py-4 bg-white hover:bg-stone-50 border-2 border-dashed border-[#27684a]/40 text-[#27684a] font-bold rounded-2xl text-sm transition flex items-center justify-center space-x-2 shadow-2xs"
                        >
                          <FolderPlus className="w-5 h-5" />
                          <span>+ Aggiungi un'altra Categoria a questo Menù</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {adminSection === 'new_menu' && (
                  <div className="max-w-2xl mx-auto bg-white rounded-3xl p-8 md:p-10 shadow-sm border border-stone-200">
                    <h3 className="font-serif text-3xl font-bold text-stone-900 mb-3">Crea un Nuovo Menù Personalizzato</h3>
                    <p className="text-stone-500 text-sm mb-8">Crea un nuovo menù (es. Menù Degustazione, Eventi, ecc.) che sarà disponibile sul sito e genererà automaticamente il codice d'incorporamento.</p>

                    <form onSubmit={handleCreateNewMenu} className="space-y-6">
                      <div>
                        <label className="block text-sm font-semibold text-stone-700 mb-2">Titolo del Menù *</label>
                        <input
                          type="text"
                          value={newMenuTitle}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewMenuTitle(val);
                            const safe = val
                              .toLowerCase()
                              .trim()
                              .normalize('NFD')
                              .replace(/[\u0300-\u036f]/g, '')
                              .replace(/[^a-z0-9_-]+/g, '_')
                              .replace(/^_+|_+$/g, '');
                            setNewMenuKey(safe);
                            setNewMenuSlug(safe.replace(/_/g, '-'));
                          }}
                          placeholder="es. Menù Vigilia 2026, Menù Pasqua, Eventi Speciali..."
                          className="w-full px-4 py-3 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-stone-700 mb-2">
                          Chiave Unica (ID interno per il database)
                        </label>
                        <input
                          type="text"
                          value={newMenuKey}
                          onChange={(e) => {
                            const safe = e.target.value
                              .toLowerCase()
                              .replace(/\s+/g, '_')
                              .replace(/[^a-z0-9_-]/g, '');
                            setNewMenuKey(safe);
                          }}
                          placeholder="es. menu_vigilia_2026"
                          className="w-full px-4 py-3 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a] font-mono text-sm bg-stone-50"
                          required
                        />
                        <span className="text-xs text-stone-400 mt-1 block">Generato automaticamente senza spazi (es. menu_vigilia_2026) per compatibilità database.</span>
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-stone-700 mb-2">Slug URL</label>
                        <input
                          type="text"
                          value={newMenuSlug}
                          onChange={(e) => {
                            const safe = e.target.value
                              .toLowerCase()
                              .replace(/\s+/g, '-')
                              .replace(/[^a-z0-9_-]/g, '');
                            setNewMenuSlug(safe);
                          }}
                          placeholder="es. menu-vigilia-2026"
                          className="w-full px-4 py-3 rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a] font-mono text-sm bg-stone-50"
                          required
                        />
                        <span className="text-xs text-stone-400 mt-1 block">Utilizzato per il link pubblico e l'indirizzo della pagina.</span>
                      </div>

                      <button
                        type="submit"
                        className="w-full py-4 bg-[#27684a] text-white font-semibold rounded-xl hover:bg-[#1e5239] transition shadow-lg text-base"
                      >
                        Crea e Inizia a Modificare Menù
                      </button>
                    </form>
                  </div>
                )}

                {adminSection === 'users' && (
                  <div className="max-w-2xl mx-auto bg-white rounded-3xl p-8 md:p-10 shadow-sm border border-stone-200 space-y-8">
                    <div>
                      <h3 className="font-serif text-3xl font-bold text-stone-900 mb-2 flex items-center space-x-3">
                        <Users className="w-7 h-7 text-[#27684a]" />
                        <span>Gestione Utenti Amministratori</span>
                      </h3>
                      <p className="text-stone-500 text-sm">Aggiungi nuovi utenti e imposta o genera una password sicura in automatico.</p>
                    </div>

                    <form onSubmit={handleAddUser} className="space-y-5 bg-stone-50 p-6 rounded-2xl border border-stone-200">
                      <h4 className="font-semibold text-stone-900 text-sm">Aggiungi Nuovo Utente</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-stone-600 mb-1">Username</label>
                          <input
                            type="text"
                            value={newUserName}
                            onChange={(e) => setNewUserName(e.target.value)}
                            placeholder="mario_rossi"
                            className="w-full px-4 py-2.5 text-sm bg-white rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a]"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-600 mb-1">Email (per invio 2FA)</label>
                          <input
                            type="email"
                            value={newUserEmail}
                            onChange={(e) => setNewUserEmail(e.target.value)}
                            placeholder="mario@ristorantelapinetina.it"
                            className="w-full px-4 py-2.5 text-sm bg-white rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a]"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-stone-600 mb-1">Ruolo</label>
                          <select
                            value={newUserRole}
                            onChange={(e) => setNewUserRole(e.target.value)}
                            className="w-full px-4 py-2.5 text-sm bg-white rounded-xl border border-stone-300 outline-none focus:ring-2 focus:ring-[#27684a]"
                          >
                            <option value="Gestore">Gestore</option>
                            <option value="Amministratore">Amministratore</option>
                            <option value="Sommelier">Sommelier</option>
                            <option value="Chef di Cucina">Chef di Cucina</option>
                          </select>
                        </div>

                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <label className="block text-xs font-semibold text-stone-600">Password di Accesso</label>
                            <button
                              type="button"
                              onClick={generateRandomPassword}
                              className="text-xs text-[#27684a] font-bold hover:underline flex items-center space-x-1"
                            >
                              <Key className="w-3 h-3" />
                              <span>⚡ Genera in automatico</span>
                            </button>
                          </div>
                          <div className="relative flex items-center">
                            <input
                              type={showPassword ? 'text' : 'password'}
                              value={newUserPassword}
                              onChange={(e) => setNewUserPassword(e.target.value)}
                              placeholder="Inserisci o genera password"
                              className="w-full px-4 py-2.5 pr-20 text-sm bg-white rounded-xl border border-stone-300 outline-none font-mono focus:ring-2 focus:ring-[#27684a]"
                            />
                            <div className="absolute right-2 flex items-center space-x-1">
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="p-1.5 text-stone-400 hover:text-stone-700 rounded transition"
                                title={showPassword ? 'Nascondi password' : 'Mostra password'}
                              >
                                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                              </button>
                              {newUserPassword && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(newUserPassword);
                                    setCopiedPassword(true);
                                    setTimeout(() => setCopiedPassword(false), 2000);
                                  }}
                                  className="p-1.5 text-[#27684a] hover:bg-[#27684a]/10 rounded transition"
                                  title="Copia password"
                                >
                                  {copiedPassword ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                                </button>
                              )}
                            </div>
                          </div>
                          <span className="text-[11px] text-stone-500 block mt-1">
                            {copiedPassword ? '✅ Password copiata negli appunti!' : 'Puoi inserire una password o cliccare su Genera.'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 flex justify-end">
                        <button
                          type="submit"
                          className="py-3 px-6 bg-[#27684a] text-white text-sm font-semibold rounded-xl hover:bg-[#1e5239] transition shadow-md flex items-center space-x-2"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Aggiungi Utente con Password</span>
                        </button>
                      </div>
                    </form>

                    <div className="space-y-3">
                      <h4 className="font-semibold text-stone-900 text-sm">Utenti Registrati con Accesso</h4>
                      {adminUsers.map((u: any) => (
                        <div key={u.id} className="flex justify-between items-center p-4 bg-white rounded-2xl border border-stone-200 shadow-2xs">
                          <div>
                            <div className="flex items-center space-x-2">
                              <span className="font-semibold text-stone-900 block text-base">{u.username}</span>
                              <span className="text-[11px] bg-stone-100 text-stone-600 px-2 py-0.5 rounded font-medium border border-stone-200">
                                {u.role || 'Gestore'}
                              </span>
                            </div>
                            <span className="text-xs text-stone-500 block mt-0.5">{u.email}</span>
                          </div>
                          {u.username !== 'assistenza@arimediagroup.it' && u.username !== 'risto114_gestore' ? (
                            <button
                              onClick={() => handleDeleteUser(u.id)}
                              className="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-3.5 py-2 rounded-xl font-semibold transition flex items-center space-x-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Elimina</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-stone-400 font-semibold px-2.5 py-1 bg-stone-50 rounded-lg border border-stone-200">
                              Admin Principale
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {adminSection === 'embeds' && (
                  <div className="max-w-4xl mx-auto bg-white rounded-3xl p-8 md:p-10 shadow-sm border border-stone-200 space-y-8">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div>
                        <span className="text-xs uppercase tracking-widest text-[#27684a] font-bold block mb-1">SEO & Integrazione WordPress</span>
                        <h3 className="font-serif text-3xl font-bold text-stone-900">Codici d'Incorporamento per il Sito Ufficiale</h3>
                        <p className="text-stone-500 text-sm mt-1">
                          Incorpora ogni singolo menù direttamente nelle pagine dedicate del sito ufficiale con layout trasparente, responsive e Schema.org SEO integrato.
                        </p>
                      </div>
                      <div className="shrink-0 bg-[#27684a]/10 text-[#27684a] px-3.5 py-1.5 rounded-xl text-xs font-bold self-start sm:self-auto border border-[#27684a]/20">
                        {menusData ? Object.keys(menusData).length : 0} Menù Attivi
                      </div>
                    </div>

                    <div className="space-y-6">
                      {menusData && Object.entries(menusData).map(([menuKey, menu]: [string, any]) => {
                        const title = menu?.title || menuKey;
                        const slug = menu?.slug || menuKey.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
                        
                        let targetUrl = `https://ristorantelapinetina.it/${slug}/`;
                        if (menuKey === 'alla_carta') targetUrl = 'https://ristorantelapinetina.it/menu/';
                        else if (menuKey === 'business_lunch') targetUrl = 'https://ristorantelapinetina.it/menu-business-lunch/';
                        else if (menuKey === 'vini') targetUrl = 'https://ristorantelapinetina.it/menu-vini/';
                        else if (menuKey === 'serata_bollito') targetUrl = 'https://ristorantelapinetina.it/serata-bollito/';

                        const encodedKey = encodeURIComponent(menuKey);
                        const iframeCode = `<iframe src="https://menu.ristorantelapinetina.it/?menu=${encodedKey}&embed=1" style="width:100%; min-height:850px; border:none; background:transparent;" title="${title.replace(/"/g, '&quot;')} - Ristorante La Pinetina" loading="lazy"></iframe>`;
                        const schemaCode = `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Restaurant",
  "name": "Ristorante La Pinetina",
  "url": "https://ristorantelapinetina.it",
  "hasMenu": {
    "@type": "Menu",
    "name": "${title.replace(/"/g, '\\"')}",
    "url": "${targetUrl}"
  }
}
</script>`;
                        return (
                          <div key={menuKey} className="bg-stone-50 p-6 rounded-2xl border border-stone-200 space-y-4">
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-serif text-xl font-bold text-[#27684a]">{title}</h4>
                                  <span className="text-[11px] font-mono bg-white px-2 py-0.5 rounded-md border border-stone-200 text-stone-600 font-medium">
                                    ID: {menuKey}
                                  </span>
                                </div>
                                <span className="text-xs text-stone-500 block mt-1">
                                  Pagina di destinazione consigliata: <code className="text-stone-800 font-semibold">{targetUrl}</code>
                                </span>
                              </div>
                              <div className="flex items-center space-x-2 shrink-0">
                                <a
                                  href={`/?menu=${encodedKey}&embed=1`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs px-3 py-1.5 bg-white border border-stone-300 rounded-lg text-stone-700 hover:text-[#27684a] font-medium transition cursor-pointer"
                                  title="Anteprima Embed Locale"
                                >
                                  Anteprima Locale ↗
                                </a>
                                <a
                                  href={`https://menu.ristorantelapinetina.it/?menu=${encodedKey}&embed=1`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs px-3.5 py-1.5 bg-[#27684a] hover:bg-[#1e5239] text-white rounded-lg font-medium shadow-2xs transition cursor-pointer"
                                  title="Anteprima Produzione WordPress"
                                >
                                  Anteprima Ufficiale ↗
                                </a>
                              </div>
                            </div>

                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <label className="text-xs font-bold text-stone-700">1. Codice Iframe (da incollare nel blocco HTML di WordPress)</label>
                                <button
                                  onClick={() => copyToClipboard(iframeCode, 'iframe_' + menuKey)}
                                  className="text-xs font-semibold text-[#27684a] hover:underline flex items-center space-x-1 cursor-pointer"
                                >
                                  {copiedEmbed === 'iframe_' + menuKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                  <span>{copiedEmbed === 'iframe_' + menuKey ? 'Copiato!' : 'Copia Iframe'}</span>
                                </button>
                              </div>
                              <pre className="p-3 bg-stone-900 text-stone-200 rounded-xl text-xs overflow-x-auto whitespace-pre-wrap font-mono select-all">
                                {iframeCode}
                              </pre>
                            </div>

                            <div>
                              <div className="flex justify-between items-center mb-1">
                                <label className="text-xs font-bold text-stone-700">2. Dati Strutturati SEO Schema.org (Google Rich Snippets)</label>
                                <button
                                  onClick={() => copyToClipboard(schemaCode, 'schema_' + menuKey)}
                                  className="text-xs font-semibold text-[#27684a] hover:underline flex items-center space-x-1 cursor-pointer"
                                >
                                  {copiedEmbed === 'schema_' + menuKey ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                  <span>{copiedEmbed === 'schema_' + menuKey ? 'Copiato!' : 'Copia Schema JSON-LD'}</span>
                                </button>
                              </div>
                              <pre className="p-3 bg-stone-900 text-emerald-400 rounded-xl text-xs overflow-x-auto whitespace-pre-wrap font-mono select-all">
                                {schemaCode}
                              </pre>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

              </div>
            )}
          </div>
        )}
      </main>

      {/* Allergens Modal */}
      {showAllergensModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-8 md:p-10 shadow-2xl relative">
            <button 
              onClick={() => setShowAllergensModal(false)}
              className="absolute top-6 right-6 p-2 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold"
            >
              ✕
            </button>
            <div className="text-center mb-8">
              <BookOpen className="w-12 h-12 text-[#27684a] mx-auto mb-3" />
              <h2 className="text-3xl font-serif font-bold text-stone-900">Tabella Ufficiale 14 Allergeni UE</h2>
              <p className="text-stone-500 text-xs mt-1">Ristorante La Pinetina - Regolamento UE n. 1169/2011</p>
            </div>

            <div className="space-y-3 bg-stone-50 p-6 rounded-2xl border border-stone-200 mb-6">
              {allergensList.map((alg) => (
                <div key={alg.id} className="text-sm text-stone-700 flex items-start space-x-3">
                  <span className="font-bold text-[#27684a] shrink-0 w-6 text-base">{alg.id}.</span>
                  <div className="leading-relaxed space-y-1">
                    <div>{alg.name.replace(/^\d+\.\s*/, '')}</div>
                    {alg.subAllergens && alg.subAllergens.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {alg.subAllergens.map((sub) => (
                          <span
                            key={sub}
                            className="text-[11px] bg-white text-stone-600 px-2 py-0.5 rounded border border-stone-200 font-medium"
                          >
                            {sub}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <p className="text-xs text-stone-500 italic pt-3 border-t border-stone-200">
                I numeri indicano gli allergeni presenti o possibili tracce.
              </p>
            </div>

            <button
              onClick={() => setShowAllergensModal(false)}
              className="w-full py-4 bg-[#27684a] text-white font-semibold rounded-2xl hover:bg-[#1e5239] shadow-lg text-base transition"
            >
              Chiudi Tabella
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
