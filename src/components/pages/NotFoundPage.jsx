import React from 'react';
import SEO from '../seo/SEO.jsx';
import provincesSeoIndex from '../../data/provincesSeoIndex.json';
import { buildProvincePath } from '../../seo/seoUtils.js';

const FEATURED_PROVINCES = [
  'Chiang Rai',
  'Songkhla',
  'Phra Nakhon Si Ayutthaya',
  'Ubon Ratchathani',
  'Chiang Mai',
  'Nan',
  'Nakhon Si Thammarat',
  'Pattani',
];

/**
 * Semantic 404 Page Component
 * Emits <meta name="robots" content="noindex, follow" /> to prevent indexing broken URLs
 * while passing link equity back to valid SIFI routes.
 */
export default function NotFoundPage({ pathname = '/404', onNavigate }) {
  const handleNav = (e, target) => {
    if (!onNavigate) return;
    e.preventDefault();
    onNavigate(target);
  };

  return (
    <div className="sifi-notfound-shell">
      <SEO
        title="404 Halaman Tidak Ditemukan | SIFI Web GIS"
        description="Halaman atau koordinat wilayah banjir yang Anda cari tidak ditemukan pada SIFI — Sistem Inventory of Flood Information."
        canonicalPath="/404"
        noindex={true}
      />

      <main className="sifi-notfound-card">
        <span className="sifi-notfound-code">404 • NOT FOUND</span>
        <h1>Halaman atau Wilayah Banjir Tidak Ditemukan</h1>
        <p>
          Maaf, alamat URL <code>{pathname}</code> tidak tersedia di indeks spasial{' '}
          <strong>SIFI — Sistem Inventory of Flood Information</strong>.
        </p>

        <div className="sifi-notfound-actions">
          <a
            href="/"
            className="sifi-notfound-primary-btn"
            onClick={(e) => handleNav(e, '/')}
          >
            Buka Peta Banjir Utama &rarr;
          </a>
        </div>

        <nav className="sifi-notfound-links" aria-label="Peta banjir provinsi utama">
          <h2>Jelajahi Peta Banjir Provinsi Populer</h2>
          <ul>
            {FEATURED_PROVINCES.map((prov) => {
              const pPath = buildProvincePath(prov);
              return (
                <li key={prov}>
                  <a href={pPath} onClick={(e) => handleNav(e, pPath)}>
                    Peta Banjir {prov}
                  </a>
                </li>
              );
            })}
          </ul>
          <p className="sifi-notfound-meta">
            Total cakupan SIFI: {provincesSeoIndex.length} provinsi terindeks.
          </p>
        </nav>
      </main>
    </div>
  );
}
