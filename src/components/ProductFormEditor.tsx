import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Trash2,
  Truck,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ApprovalStatus,
  BrandDTO,
  CategoryDTO,
  ProductDTO,
  ProductSpec,
} from '../shared/types.ts';

interface EditableVariant {
  localId: string;
  attributeType: string;
  label: string;
  sku: string;
  priceDelta: number;
  stockQty: number;
}

interface ProductFormEditorProps {
  mode: 'admin' | 'vendor';
  layout?: 'modal' | 'inline';
  initialProduct?: Partial<ProductDTO> | null;
  categories: CategoryDTO[];
  brands: BrandDTO[];
  onCategoryCreated: (category: CategoryDTO) => void;
  onBrandCreated: (brand: BrandDTO) => void;
  onSaved: (product: ProductDTO, isNew: boolean) => void | Promise<void>;
  onCancel: () => void;
  onToast: (msg: string) => void;
}

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function inferSvgKind(categorySlug: string): string {
  const s = categorySlug.toLowerCase();
  if (s.includes('dash') || s.includes('cam')) return 'dashcam';
  if (s.includes('power') || s.includes('bank')) return 'powerbank';
  if (s.includes('audio') || s.includes('tws') || s.includes('ear') || s.includes('head')) return 'tws';
  if (s.includes('cable')) return 'cable';
  if (s.includes('watch')) return 'watch';
  return 'charger';
}

function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const maxDim = 1000;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const inputCls = (hasError?: boolean) =>
  `w-full h-10 px-3 rounded-lg text-sm bg-white dark:bg-[#072114] text-slate-900 dark:text-white border transition-colors focus:outline-none focus:ring-2 ${
    hasError
      ? 'border-red-500 focus:ring-red-500/30'
      : 'border-slate-300 dark:border-[#1E4630] focus:border-[#16A34A] focus:ring-[#16A34A]/20'
  }`;

const textareaCls = (hasError?: boolean) =>
  `w-full p-3 rounded-lg text-sm bg-white dark:bg-[#072114] text-slate-900 dark:text-white border transition-colors focus:outline-none focus:ring-2 ${
    hasError
      ? 'border-red-500 focus:ring-red-500/30'
      : 'border-slate-300 dark:border-[#1E4630] focus:border-[#16A34A] focus:ring-[#16A34A]/20'
  }`;

const labelCls = 'block text-xs font-semibold text-slate-700 dark:text-emerald-100/90 mb-1.5';

const sectionCls =
  'rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] p-5 space-y-4';

export function ProductFormEditor({
  mode,
  layout = 'modal',
  initialProduct,
  categories,
  brands,
  onCategoryCreated,
  onBrandCreated,
  onSaved,
  onCancel,
  onToast,
}: ProductFormEditorProps) {
  const isEditing = Boolean(initialProduct?.id);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Derive initial parent vs sub-category
  const initialCatMatch = useMemo(
    () => categories.find((c) => c.id === initialProduct?.categoryId),
    [categories, initialProduct?.categoryId],
  );
  const defaultRootId = useMemo(
    () => categories.find((c) => c.parentId === null && c.isActive !== false)?.id ?? categories[0]?.id ?? 0,
    [categories],
  );

  const [nameEn, setNameEn] = useState(initialProduct?.nameEn ?? '');
  const [nameBn, setNameBn] = useState(initialProduct?.nameBn ?? '');
  const [modelName, setModelName] = useState(initialProduct?.modelName ?? '');
  const [sku, setSku] = useState(initialProduct?.sku ?? '');
  const [slug, setSlug] = useState(initialProduct?.slug ?? '');
  const [slugManual, setSlugManual] = useState(Boolean(initialProduct?.id));
  const [shortDescEn, setShortDescEn] = useState(initialProduct?.shortDescEn ?? '');
  const [descriptionEn, setDescriptionEn] = useState(initialProduct?.descriptionEn ?? '');
  const [descriptionBn, setDescriptionBn] = useState(initialProduct?.descriptionBn ?? '');

  // Media gallery
  const [galleryImages, setGalleryImages] = useState<string[]>(() => {
    const g = Array.isArray(initialProduct?.galleryImages) ? initialProduct.galleryImages.filter(Boolean) : [];
    const p = initialProduct?.primaryImage?.trim();
    if (p && !g.includes(p)) return [p, ...g];
    return g;
  });
  const [primaryImage, setPrimaryImage] = useState<string | null>(
    initialProduct?.primaryImage ?? initialProduct?.galleryImages?.[0] ?? null,
  );
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  // Specs
  const [specs, setSpecs] = useState<ProductSpec[]>(
    Array.isArray(initialProduct?.specs) && initialProduct.specs.length > 0
      ? initialProduct.specs
      : [{ labelEn: '', labelBn: '', value: '' }],
  );

  // Organization
  const [parentCategoryId, setParentCategoryId] = useState<number>(() => {
    if (initialCatMatch) return initialCatMatch.parentId ?? initialCatMatch.id;
    return defaultRootId;
  });
  const [subCategoryId, setSubCategoryId] = useState<number | ''>(() => {
    if (initialCatMatch?.parentId) return initialCatMatch.id;
    return '';
  });
  const [brandId, setBrandId] = useState<number | ''>(initialProduct?.brandId ?? '');
  const [tags, setTags] = useState<string[]>(Array.isArray(initialProduct?.tags) ? initialProduct.tags : []);
  const [tagInput, setTagInput] = useState('');

  // Status
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus>(() => {
    if (initialProduct?.approvalStatus) return initialProduct.approvalStatus;
    return mode === 'vendor' ? 'pending_approval' : 'published';
  });
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.isFeatured));

  // Pricing
  const [regularPrice, setRegularPrice] = useState<string>(
    initialProduct?.regularPrice ? String(initialProduct.regularPrice) : '',
  );
  const [salePrice, setSalePrice] = useState<string>(
    initialProduct?.salePrice !== null && initialProduct?.salePrice !== undefined
      ? String(initialProduct.salePrice)
      : '',
  );
  const [costPrice, setCostPrice] = useState<string>(
    (initialProduct?.purchasePrice ?? initialProduct?.costPrice) !== null &&
      (initialProduct?.purchasePrice ?? initialProduct?.costPrice) !== undefined
      ? String(initialProduct?.purchasePrice ?? initialProduct?.costPrice)
      : '',
  );

  // Inventory
  const [stockQty, setStockQty] = useState<string>(
    initialProduct?.stockQty !== undefined ? String(initialProduct.stockQty) : '10',
  );
  const [lowStockThreshold, setLowStockThreshold] = useState<string>(
    initialProduct?.lowStockThreshold !== undefined ? String(initialProduct.lowStockThreshold) : '5',
  );

  // Variants
  const [variantsOpen, setVariantsOpen] = useState(
    Boolean(initialProduct?.variants && initialProduct.variants.length > 0),
  );
  const [variants, setVariants] = useState<EditableVariant[]>(() =>
    (initialProduct?.variants ?? []).map((v, idx) => ({
      localId: `v-${v.id}-${idx}`,
      attributeType: v.attributeType || 'Color',
      label: v.label,
      sku: v.sku,
      priceDelta: v.priceDelta ?? 0,
      stockQty: v.stockQty ?? 0,
    })),
  );

  // Warranty & Shipping
  const [warrantyType, setWarrantyType] = useState(initialProduct?.warrantyType || 'Official Warranty');
  const [warrantyDuration, setWarrantyDuration] = useState(initialProduct?.warrantyDuration || '12 Months');
  const [weightKg, setWeightKg] = useState(initialProduct?.weightKg || '');

  // SEO
  const [seoOpen, setSeoOpen] = useState(false);
  const [seoTitle, setSeoTitle] = useState(initialProduct?.seoTitle ?? '');
  const [seoDescription, setSeoDescription] = useState(initialProduct?.seoDescription ?? '');
  const [metaKeywords, setMetaKeywords] = useState(initialProduct?.metaKeywords ?? '');

  // Inline quick-add popovers
  const [quickAddMode, setQuickAddMode] = useState<null | 'category' | 'subcategory' | 'brand'>(null);
  const [quickCatNameEn, setQuickCatNameEn] = useState('');
  const [quickCatNameBn, setQuickCatNameBn] = useState('');
  const [quickBrandName, setQuickBrandName] = useState('');
  const [quickBrandCountry, setQuickBrandCountry] = useState('');
  const [quickBrandLogo, setQuickBrandLogo] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickError, setQuickError] = useState('');

  // Form state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formBannerError, setFormBannerError] = useState('');
  const [saving, setSaving] = useState(false);

  const rootCategories = useMemo(
    () => categories.filter((c) => c.parentId === null && c.isActive !== false),
    [categories],
  );
  const subCategories = useMemo(
    () => categories.filter((c) => c.parentId === parentCategoryId && c.isActive !== false),
    [categories, parentCategoryId],
  );

  // Auto-select default root category once loaded
  useEffect(() => {
    if (!parentCategoryId && defaultRootId) {
      setParentCategoryId(defaultRootId);
    }
  }, [parentCategoryId, defaultRootId]);

  // Auto-generate URL slug from English Title unless user manually edited
  useEffect(() => {
    if (!slugManual && nameEn.trim()) {
      setSlug(toSlug(nameEn));
    }
  }, [nameEn, slugManual]);

  // Auto-toggle to Out of Stock when stock is 0 (unless draft or pending approval)
  const stockNum = Number(stockQty);
  const handleStockChange = (val: string) => {
    setStockQty(val);
    const n = Number(val);
    if (val !== '' && Number.isFinite(n) && n === 0) {
      if (approvalStatus === 'published') {
        setApprovalStatus('out_of_stock');
      }
    } else if (n > 0 && approvalStatus === 'out_of_stock') {
      setApprovalStatus(mode === 'admin' ? 'published' : 'pending_approval');
    }
  };

  // Live discount & margin calculation
  const regNum = Number(regularPrice) || 0;
  const saleNum = salePrice.trim() !== '' ? Number(salePrice) : null;
  const costNum = costPrice.trim() !== '' ? Number(costPrice) : null;
  const hasDiscount = regNum > 0 && saleNum !== null && saleNum > 0 && saleNum < regNum;
  const discountSave = hasDiscount && saleNum !== null ? regNum - saleNum : 0;
  const discountPct = hasDiscount && regNum > 0 ? Math.round((discountSave / regNum) * 100) : 0;
  const effectivePrice = saleNum !== null && saleNum > 0 ? saleNum : regNum;
  const saleExceedsRegular = regNum > 0 && saleNum !== null && saleNum > regNum;
  const profitMargin = costNum !== null && effectivePrice > 0 ? effectivePrice - costNum : null;
  const profitMarginPct =
    profitMargin !== null && effectivePrice > 0 ? Math.round((profitMargin / effectivePrice) * 100) : null;

  const handleAutoGenerateSku = () => {
    const brandObj = brands.find((b) => b.id === Number(brandId));
    const catObj =
      categories.find((c) => c.id === Number(subCategoryId)) ??
      categories.find((c) => c.id === Number(parentCategoryId));
    const bCode = (brandObj?.name || 'DG').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'DG';
    const cCode = (catObj?.nameEn || 'GDG').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || 'GD';
    const mCode = (modelName || nameEn)
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase();
    const rand = Math.floor(100 + Math.random() * 899);
    const nextSku = [bCode, cCode, mCode || rand.toString(), mCode ? rand.toString() : '']
      .filter(Boolean)
      .join('-');
    setSku(nextSku);
    setErrors((prev) => ({ ...prev, sku: '' }));
  };

  // Image handling
  const addImageFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (list.length === 0) {
      onToast('Please drop or select valid image files (PNG, JPG, WebP).');
      return;
    }
    const availableSlots = Math.max(0, 12 - galleryImages.length);
    if (availableSlots === 0) {
      onToast('Maximum 12 gallery images allowed per product.');
      return;
    }
    try {
      const compressed = await Promise.all(list.slice(0, availableSlots).map(compressImageFile));
      setGalleryImages((prev) => {
        const next = [...prev, ...compressed];
        if (!primaryImage && next[0]) setPrimaryImage(next[0]);
        return next;
      });
    } catch {
      onToast('One or more images could not be processed.');
    }
  };

  const handleAddImageUrl = () => {
    const url = imageUrlInput.trim();
    if (!url) return;
    if (!url.startsWith('https://') && !url.startsWith('http://') && !url.startsWith('/')) {
      setErrors((prev) => ({ ...prev, imageUrl: 'URL must start with https:// or http://' }));
      return;
    }
    if (galleryImages.length >= 12) {
      setErrors((prev) => ({ ...prev, imageUrl: 'Maximum 12 images allowed.' }));
      return;
    }
    setErrors((prev) => ({ ...prev, imageUrl: '' }));
    if (!galleryImages.includes(url)) {
      const next = [...galleryImages, url];
      setGalleryImages(next);
      if (!primaryImage) setPrimaryImage(url);
    }
    setImageUrlInput('');
  };

  const handleRemoveImage = (url: string) => {
    const next = galleryImages.filter((u) => u !== url);
    setGalleryImages(next);
    if (primaryImage === url) {
      setPrimaryImage(next[0] ?? null);
    }
  };

  // Tags
  const addTagFromInput = () => {
    const clean = tagInput
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0 && t.length <= 40);
    if (clean.length === 0) return;
    setTags((prev) => Array.from(new Set([...prev, ...clean])).slice(0, 20));
    setTagInput('');
  };

  // Quick-Add API handlers
  const handleQuickCreateCategory = async (isSub: boolean) => {
    const cleanEn = quickCatNameEn.trim();
    if (!cleanEn) {
      setQuickError('Category name (EN) is required.');
      return;
    }
    if (isSub && !parentCategoryId) {
      setQuickError('Select a parent category first.');
      return;
    }
    setQuickBusy(true);
    setQuickError('');
    try {
      const endpoint = mode === 'admin' ? '/api/admin/categories' : '/api/vendor/categories';
      const res = await apiFetch<{ category: CategoryDTO }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          nameEn: cleanEn,
          nameBn: quickCatNameBn.trim() || cleanEn,
          parentId: isSub ? parentCategoryId : null,
        }),
      });
      onCategoryCreated(res.category);
      if (isSub) {
        setSubCategoryId(res.category.id);
      } else {
        setParentCategoryId(res.category.id);
        setSubCategoryId('');
      }
      setQuickCatNameEn('');
      setQuickCatNameBn('');
      setQuickAddMode(null);
      onToast(`${isSub ? 'Sub-category' : 'Category'} "${res.category.nameEn}" added & selected!`);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Failed to create category.');
    } finally {
      setQuickBusy(false);
    }
  };

  const handleQuickCreateBrand = async () => {
    const cleanName = quickBrandName.trim();
    if (!cleanName) {
      setQuickError('Brand name is required.');
      return;
    }
    const logo = quickBrandLogo.trim();
    if (logo && !logo.startsWith('https://') && !logo.startsWith('http://')) {
      setQuickError('Logo URL must start with https:// or http://');
      return;
    }
    setQuickBusy(true);
    setQuickError('');
    try {
      const endpoint = mode === 'admin' ? '/api/admin/brands' : '/api/vendor/brands';
      const res = await apiFetch<{ brand: BrandDTO }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          name: cleanName,
          country: quickBrandCountry.trim(),
          logoUrl: logo,
        }),
      });
      onBrandCreated(res.brand);
      setBrandId(res.brand.id);
      setQuickBrandName('');
      setQuickBrandCountry('');
      setQuickBrandLogo('');
      setQuickAddMode(null);
      onToast(`Brand "${res.brand.name}" added & selected!`);
    } catch (err) {
      setQuickError(err instanceof Error ? err.message : 'Failed to create brand.');
    } finally {
      setQuickBusy(false);
    }
  };

  // Validate & Submit
  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (nameEn.trim().length < 3) next.nameEn = 'Product Title (EN) must be at least 3 characters.';
    if (sku.trim().length < 2) next.sku = 'SKU is required (min 2 characters).';
    if (!parentCategoryId) next.category = 'Please select or create a Category.';
    if (!Number.isFinite(regNum) || regNum <= 0) next.regularPrice = 'Regular price must be greater than ৳0.';
    if (salePrice.trim() !== '') {
      if (saleNum === null || !Number.isFinite(saleNum) || saleNum <= 0) {
        next.salePrice = 'Enter a valid sale price or leave empty.';
      } else if (saleNum > regNum) {
        next.salePrice = 'Sale price cannot exceed Regular price.';
      }
    }
    if (costPrice.trim() !== '' && (costNum === null || !Number.isFinite(costNum) || costNum < 0)) {
      next.costPrice = 'Cost price cannot be negative.';
    }
    if (stockQty.trim() === '' || !Number.isFinite(stockNum) || stockNum < 0) {
      next.stockQty = 'Stock quantity must be 0 or greater.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setFormBannerError('Please fix the highlighted fields below before saving.');
      return false;
    }
    setFormBannerError('');
    return true;
  };

  const handleSubmit = async (overrideStatus?: ApprovalStatus) => {
    if (!validate()) return;

    const targetCategoryId = subCategoryId ? Number(subCategoryId) : Number(parentCategoryId);
    const chosenCat = categories.find((c) => c.id === targetCategoryId);
    let finalStatus: ApprovalStatus = overrideStatus ?? approvalStatus;
    if (stockNum === 0 && finalStatus !== 'draft' && finalStatus !== 'pending_approval') {
      finalStatus = 'out_of_stock';
    }

    const cleanSpecs = specs.filter((s) => s.labelEn.trim() && s.value.trim());
    const cleanVariants = variants
      .filter((v) => v.label.trim())
      .map((v, idx) => ({
        attributeType: v.attributeType.trim() || 'Color',
        label: v.label.trim(),
        sku: v.sku.trim() || `${sku.trim()}-V${idx + 1}`,
        priceDelta: Number.isFinite(Number(v.priceDelta)) ? Math.round(Number(v.priceDelta)) : 0,
        stockQty: Math.max(0, Math.round(Number(v.stockQty) || 0)),
      }));

    const warrantySummary =
      warrantyType === 'No Warranty' ? 'No Warranty' : `${warrantyDuration} ${warrantyType}`.trim();

    const payload = {
      sku: sku.trim().toUpperCase(),
      modelName: modelName.trim(),
      slug: (slug.trim() || toSlug(nameEn)).slice(0, 180),
      nameEn: nameEn.trim(),
      nameBn: nameBn.trim() || nameEn.trim(),
      shortDescEn: shortDescEn.trim() || descriptionEn.trim().slice(0, 180),
      shortDescBn: shortDescEn.trim() || descriptionBn.trim().slice(0, 180),
      descriptionEn: descriptionEn.trim(),
      descriptionBn: descriptionBn.trim() || descriptionEn.trim(),
      categoryId: targetCategoryId,
      brandId: brandId ? Number(brandId) : null,
      regularPrice: Math.round(regNum),
      salePrice: saleNum !== null && saleNum > 0 ? Math.round(saleNum) : null,
      costPrice: costNum !== null ? Math.round(costNum) : null,
      purchasePrice: costNum !== null ? Math.round(costNum) : null,
      stockQty: Math.round(stockNum),
      lowStockThreshold: Math.max(0, Math.round(Number(lowStockThreshold) || 0)),
      primaryImage: primaryImage || galleryImages[0] || null,
      galleryImages,
      svgKind: inferSvgKind(chosenCat?.slug ?? initialProduct?.svgKind ?? ''),
      specs: cleanSpecs,
      tags,
      warrantyType,
      warrantyDuration: warrantyType === 'No Warranty' ? 'None' : warrantyDuration,
      warrantyTextEn: warrantySummary,
      warrantyTextBn: warrantySummary,
      weightKg: weightKg.trim(),
      seoTitle: seoTitle.trim(),
      seoDescription: seoDescription.trim(),
      metaKeywords: metaKeywords.trim(),
      approvalStatus: finalStatus,
      isFeatured,
      isActive: finalStatus !== 'draft',
      variants: cleanVariants,
    };

    setSaving(true);
    try {
      const basePath = mode === 'admin' ? '/api/admin/products' : '/api/vendor/products';
      const url = isEditing && initialProduct?.id ? `${basePath}/${initialProduct.id}` : basePath;
      const method = isEditing && initialProduct?.id ? 'PUT' : 'POST';
      const res = await apiFetch<{ product: ProductDTO }>(url, {
        method,
        body: JSON.stringify(payload),
      });
      await onSaved(res.product, !isEditing);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save product.';
      setFormBannerError(msg);
      onToast(msg);
    } finally {
      setSaving(false);
    }
  };

  const formContent = (
    <div
      className={
        layout === 'modal'
          ? 'relative w-full max-w-6xl max-h-[94vh] flex flex-col bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl shadow-2xl overflow-hidden'
          : 'flex flex-col bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1A3E2A] rounded-2xl overflow-hidden'
      }
    >
      {/* Sticky Header */}
      <div className="shrink-0 px-6 py-4 bg-white dark:bg-[#05190E] border-b border-slate-200 dark:border-[#1A3E2A] flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#16A34A]">
            {mode === 'admin' ? 'Admin Catalog Manager' : 'Vendor Product Studio'}
          </p>
          <h2 className="font-display font-bold text-xl text-slate-900 dark:text-white">
            {isEditing ? `Edit Product — ${initialProduct?.sku || ''}` : 'Create New Product'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close form"
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#0D2B1B] transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Scrollable 2-Column Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {formBannerError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formBannerError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* ==================== LEFT COLUMN: Core Details & Media ==================== */}
          <div className="lg:col-span-7 space-y-5">
            {/* 1. Titles & Identifiers */}
            <div className={sectionCls}>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-[#16A34A]" /> Core Product Details
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>
                    Product Title (EN) <span className="text-red-500">*</span>
                  </label>
                  <input
                    value={nameEn}
                    onChange={(e) => {
                      setNameEn(e.target.value);
                      if (errors.nameEn) setErrors((prev) => ({ ...prev, nameEn: '' }));
                    }}
                    placeholder="e.g. Anker 735 GaNPrime 65W Charger"
                    className={inputCls(Boolean(errors.nameEn))}
                  />
                  {errors.nameEn && <p className="text-[11px] text-red-500 mt-1">{errors.nameEn}</p>}
                </div>

                <div>
                  <label className={labelCls}>Product Title (বাংলা)</label>
                  <input
                    value={nameBn}
                    onChange={(e) => setNameBn(e.target.value)}
                    placeholder="যেমন: অ্যাঙ্কার ৭৩৫ ৬৫ ওয়াট চার্জার"
                    className={inputCls()}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Short Item Name / Model Number</label>
                  <input
                    value={modelName}
                    onChange={(e) => setModelName(e.target.value)}
                    placeholder="e.g. A2668 / GaN-65W (Used on invoices)"
                    className={inputCls()}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    SKU Code <span className="text-red-500">*</span>
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={sku}
                      onChange={(e) => {
                        setSku(e.target.value.toUpperCase());
                        if (errors.sku) setErrors((prev) => ({ ...prev, sku: '' }));
                      }}
                      placeholder="e.g. ANK-CH-A266"
                      className={`${inputCls(Boolean(errors.sku))} font-mono`}
                    />
                    <button
                      type="button"
                      onClick={handleAutoGenerateSku}
                      title="Auto-Generate SKU"
                      className="shrink-0 h-10 px-3 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] border border-[#16A34A]/30 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#16A34A] hover:text-white transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> Auto
                    </button>
                  </div>
                  {errors.sku && <p className="text-[11px] text-red-500 mt-1">{errors.sku}</p>}
                </div>
              </div>

              <div>
                <label className={labelCls}>Short Highlight Summary (Optional)</label>
                <input
                  value={shortDescEn}
                  onChange={(e) => setShortDescEn(e.target.value)}
                  placeholder="Compact 3-port GaN wall charger with ActiveShield 2.0 temperature guard."
                  className={inputCls()}
                />
              </div>
            </div>

            {/* 2. Media Gallery */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <ImagePlus className="w-4 h-4 text-[#16A34A]" /> Media Gallery
                </h3>
                <span className="text-[11px] font-mono text-slate-500">{galleryImages.length} / 12 images</span>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (e.dataTransfer.files?.length) addImageFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#16A34A] bg-[#DCFCE7]/50 dark:bg-[#163E28]/60'
                    : 'border-slate-300 dark:border-[#245339] hover:border-[#16A34A] bg-slate-50 dark:bg-[#072114]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) addImageFiles(e.target.files);
                    e.target.value = '';
                  }}
                />
                <Upload className="w-7 h-7 mx-auto text-[#16A34A] mb-2" />
                <p className="text-sm font-semibold text-slate-800 dark:text-white">
                  Drag & drop product photos here, or click to browse
                </p>
                <p className="text-[11px] text-slate-500 dark:text-emerald-200/70 mt-1">
                  Supports PNG, JPG, WebP — automatically optimized for fast loading (up to 12 photos)
                </p>
              </div>

              <div>
                <label className={labelCls}>Or Add Image by URL</label>
                <div className="flex gap-2">
                  <input
                    value={imageUrlInput}
                    onChange={(e) => {
                      setImageUrlInput(e.target.value);
                      if (errors.imageUrl) setErrors((prev) => ({ ...prev, imageUrl: '' }));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddImageUrl();
                      }
                    }}
                    placeholder="https://example.com/product-photo.jpg"
                    className={inputCls(Boolean(errors.imageUrl))}
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="shrink-0 h-10 px-4 rounded-lg bg-slate-900 dark:bg-[#16A34A] text-white text-xs font-semibold hover:opacity-90"
                  >
                    Add URL
                  </button>
                </div>
                {errors.imageUrl && <p className="text-[11px] text-red-500 mt-1">{errors.imageUrl}</p>}
              </div>

              {galleryImages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {galleryImages.map((imgUrl, idx) => {
                    const isPrimary = primaryImage === imgUrl || (!primaryImage && idx === 0);
                    return (
                      <div
                        key={`${imgUrl.slice(0, 32)}-${idx}`}
                        className={`group relative rounded-xl overflow-hidden border-2 bg-slate-100 dark:bg-[#05190E] aspect-square ${
                          isPrimary ? 'border-[#16A34A]' : 'border-slate-200 dark:border-[#1E4630]'
                        }`}
                      >
                        <img src={imgUrl} alt={`Product ${idx + 1}`} className="w-full h-full object-cover" />
                        {isPrimary && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#16A34A] text-white text-[10px] font-bold inline-flex items-center gap-0.5 shadow">
                            <Star className="w-2.5 h-2.5 fill-current" /> Primary
                          </span>
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/75 via-black/40 to-transparent flex items-center justify-between gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          {!isPrimary ? (
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(imgUrl)}
                              className="px-2 py-1 rounded bg-white/95 text-slate-900 text-[10px] font-bold hover:bg-[#16A34A] hover:text-white transition-colors"
                            >
                              Set Primary
                            </button>
                          ) : (
                            <span className="text-[10px] text-emerald-300 font-semibold pl-1">Main</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(imgUrl)}
                            aria-label="Remove image"
                            className="p-1 rounded bg-red-600/90 text-white hover:bg-red-700"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Description & Key Specifications */}
            <div className={sectionCls}>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Descriptions & Specifications
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Full Description (EN)</label>
                  <textarea
                    rows={4}
                    value={descriptionEn}
                    onChange={(e) => setDescriptionEn(e.target.value)}
                    placeholder="Detailed features, compatibility, in-box contents..."
                    className={textareaCls()}
                  />
                </div>
                <div>
                  <label className={labelCls}>Full Description (বাংলা)</label>
                  <textarea
                    rows={4}
                    value={descriptionBn}
                    onChange={(e) => setDescriptionBn(e.target.value)}
                    placeholder="পণ্যের বিস্তারিত বিবরণ, বক্সে যা যা থাকছে..."
                    className={textareaCls()}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-[#1A3E2A] space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
                    Key Specifications (Key / Value Pairs)
                  </label>
                  <button
                    type="button"
                    onClick={() => setSpecs((prev) => [...prev, { labelEn: '', labelBn: '', value: '' }])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#DCFCE7] dark:bg-[#163E28] text-[#15803D] dark:text-[#22C55E] text-[11px] font-semibold"
                  >
                    <Plus className="w-3 h-3" /> Add Row
                  </button>
                </div>

                {specs.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      placeholder="Key (e.g. Output)"
                      value={row.labelEn}
                      onChange={(e) =>
                        setSpecs((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, labelEn: e.target.value, labelBn: e.target.value } : s)),
                        )
                      }
                      className={`${inputCls()} col-span-5 h-9 text-xs`}
                    />
                    <input
                      placeholder="Value (e.g. 65W PD 3.0)"
                      value={row.value}
                      onChange={(e) =>
                        setSpecs((prev) => prev.map((s, i) => (i === idx ? { ...s, value: e.target.value } : s)))
                      }
                      className={`${inputCls()} col-span-6 h-9 text-xs`}
                    />
                    <button
                      type="button"
                      onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove specification row"
                      className="col-span-1 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. Collapsible SEO Section */}
            <div className="rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] overflow-hidden">
              <button
                type="button"
                onClick={() => setSeoOpen((o) => !o)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left"
              >
                <span className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#16A34A]" /> Search Engine Optimization (SEO)
                  <span className="text-[11px] font-normal text-slate-400">Optional</span>
                </span>
                {seoOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {seoOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-[#1A3E2A] space-y-3.5">
                  <div>
                    <label className={labelCls}>Meta Title</label>
                    <input
                      value={seoTitle}
                      onChange={(e) => setSeoTitle(e.target.value)}
                      placeholder={nameEn ? `${nameEn} Price in Bangladesh | DigiShop` : 'SEO page title'}
                      className={inputCls()}
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-emerald-100/90">URL Slug</label>
                      <button
                        type="button"
                        onClick={() => {
                          setSlugManual(false);
                          setSlug(toSlug(nameEn));
                        }}
                        className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                      >
                        Reset from title
                      </button>
                    </div>
                    <input
                      value={slug}
                      onChange={(e) => {
                        setSlugManual(true);
                        setSlug(toSlug(e.target.value));
                      }}
                      placeholder="anker-735-ganprime-65w-charger"
                      className={`${inputCls()} font-mono text-xs`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Meta Description</label>
                    <textarea
                      rows={2}
                      value={seoDescription}
                      onChange={(e) => setSeoDescription(e.target.value)}
                      placeholder="Brief summary shown in Google search results (150–160 characters)."
                      className={textareaCls()}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Meta Keywords</label>
                    <input
                      value={metaKeywords}
                      onChange={(e) => setMetaKeywords(e.target.value)}
                      placeholder={nameEn ? `${nameEn}, price in Bangladesh, buy online BD` : 'comma-separated keywords'}
                      className={inputCls()}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ==================== RIGHT COLUMN: Organization, Pricing, Stock & Shipping ==================== */}
          <div className="lg:col-span-5 space-y-5">
            {/* 1. Status */}
            <div className={sectionCls}>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Listing Status
              </h3>
              <div>
                <label className={labelCls}>Visibility & Approval Status</label>
                <select
                  value={approvalStatus}
                  onChange={(e) => setApprovalStatus(e.target.value as ApprovalStatus)}
                  className={inputCls()}
                >
                  <option value="draft">Draft (Hidden from store)</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="published" disabled={mode === 'vendor' && !isEditing}>
                    Published (Live on store)
                  </option>
                  <option value="out_of_stock">Out of Stock</option>
                </select>
                {mode === 'vendor' && (
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/70 mt-1.5">
                    New vendor listings default to <strong>Pending Approval</strong> until reviewed by Admin.
                  </p>
                )}
              </div>

              {mode === 'admin' && (
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-emerald-100 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="w-4 h-4 accent-[#16A34A] rounded"
                  />
                  Highlight as Featured Product on Homepage
                </label>
              )}
            </div>

            {/* 2. Organization + Inline Quick-Add */}
            <div className={sectionCls}>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                Organization & Taxonomy
              </h3>

              {/* Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddMode(quickAddMode === 'category' ? null : 'category');
                      setQuickError('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A] hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Add Category
                  </button>
                </div>
                <select
                  value={parentCategoryId}
                  onChange={(e) => {
                    setParentCategoryId(Number(e.target.value));
                    setSubCategoryId('');
                    if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
                  }}
                  className={inputCls(Boolean(errors.category))}
                >
                  <option value={0}>Select Category...</option>
                  {rootCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
                {errors.category && <p className="text-[11px] text-red-500 mt-1">{errors.category}</p>}

                {quickAddMode === 'category' && (
                  <div className="mt-2 p-3 rounded-xl bg-[#DCFCE7]/40 dark:bg-[#05190E] border border-[#16A34A]/40 space-y-2">
                    <p className="text-[11px] font-bold text-[#15803D] dark:text-[#22C55E]">Quick-Add New Category</p>
                    <input
                      value={quickCatNameEn}
                      onChange={(e) => setQuickCatNameEn(e.target.value)}
                      placeholder="Category Name (EN) *"
                      className={`${inputCls()} h-9 text-xs`}
                    />
                    <input
                      value={quickCatNameBn}
                      onChange={(e) => setQuickCatNameBn(e.target.value)}
                      placeholder="Category Name (বাংলা, optional)"
                      className={`${inputCls()} h-9 text-xs`}
                    />
                    {quickError && <p className="text-[11px] text-red-500">{quickError}</p>}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickAddMode(null)}
                        className="px-2.5 py-1 rounded text-xs text-slate-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={quickBusy}
                        onClick={() => handleQuickCreateCategory(false)}
                        className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {quickBusy ? 'Saving...' : 'Save & Select'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Sub-Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
                    Sub-Category
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddMode(quickAddMode === 'subcategory' ? null : 'subcategory');
                      setQuickError('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A] hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Add Sub-Category
                  </button>
                </div>
                <select
                  value={subCategoryId}
                  onChange={(e) => setSubCategoryId(e.target.value ? Number(e.target.value) : '')}
                  className={inputCls()}
                >
                  <option value="">— None (Use parent category) —</option>
                  {subCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>

                {quickAddMode === 'subcategory' && (
                  <div className="mt-2 p-3 rounded-xl bg-[#DCFCE7]/40 dark:bg-[#05190E] border border-[#16A34A]/40 space-y-2">
                    <p className="text-[11px] font-bold text-[#15803D] dark:text-[#22C55E]">
                      Quick-Add Sub-Category under {rootCategories.find((c) => c.id === parentCategoryId)?.nameEn || 'Parent'}
                    </p>
                    <input
                      value={quickCatNameEn}
                      onChange={(e) => setQuickCatNameEn(e.target.value)}
                      placeholder="Sub-Category Name (EN) *"
                      className={`${inputCls()} h-9 text-xs`}
                    />
                    <input
                      value={quickCatNameBn}
                      onChange={(e) => setQuickCatNameBn(e.target.value)}
                      placeholder="Sub-Category Name (বাংলা, optional)"
                      className={`${inputCls()} h-9 text-xs`}
                    />
                    {quickError && <p className="text-[11px] text-red-500">{quickError}</p>}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickAddMode(null)}
                        className="px-2.5 py-1 rounded text-xs text-slate-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={quickBusy}
                        onClick={() => handleQuickCreateCategory(true)}
                        className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {quickBusy ? 'Saving...' : 'Save & Select'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Brand */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-emerald-100/90">Brand</label>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddMode(quickAddMode === 'brand' ? null : 'brand');
                      setQuickError('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16A34A] hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Add Brand
                  </button>
                </div>
                <select
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value ? Number(e.target.value) : '')}
                  className={inputCls()}
                >
                  <option value="">No Brand / Generic</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>

                {quickAddMode === 'brand' && (
                  <div className="mt-2 p-3 rounded-xl bg-[#DCFCE7]/40 dark:bg-[#05190E] border border-[#16A34A]/40 space-y-2">
                    <p className="text-[11px] font-bold text-[#15803D] dark:text-[#22C55E]">Quick-Add New Brand</p>
                    <input
                      value={quickBrandName}
                      onChange={(e) => setQuickBrandName(e.target.value)}
                      placeholder="Brand Name (e.g. Baseus) *"
                      className={`${inputCls()} h-9 text-xs`}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={quickBrandCountry}
                        onChange={(e) => setQuickBrandCountry(e.target.value)}
                        placeholder="Country (optional)"
                        className={`${inputCls()} h-9 text-xs`}
                      />
                      <input
                        value={quickBrandLogo}
                        onChange={(e) => setQuickBrandLogo(e.target.value)}
                        placeholder="Logo URL (optional)"
                        className={`${inputCls()} h-9 text-xs`}
                      />
                    </div>
                    {quickError && <p className="text-[11px] text-red-500">{quickError}</p>}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setQuickAddMode(null)}
                        className="px-2.5 py-1 rounded text-xs text-slate-500"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={quickBusy}
                        onClick={handleQuickCreateBrand}
                        className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold disabled:opacity-60"
                      >
                        {quickBusy ? 'Saving...' : 'Save & Select'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Tags */}
              <div>
                <label className={labelCls}>Tags (Press Enter or comma)</label>
                <div className="flex gap-2">
                  <input
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTagFromInput();
                      }
                    }}
                    placeholder="e.g. GaN, Fast Charge, Type-C"
                    className={`${inputCls()} h-9 text-xs`}
                  />
                  <button
                    type="button"
                    onClick={addTagFromInput}
                    className="h-9 px-3 rounded-lg border border-slate-300 dark:border-[#245339] text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map((t) => (
                      <span
                        key={t}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#163E28] text-xs font-medium text-slate-700 dark:text-emerald-200"
                      >
                        #{t}
                        <button
                          type="button"
                          onClick={() => setTags((prev) => prev.filter((x) => x !== t))}
                          aria-label={`Remove tag ${t}`}
                          className="text-slate-400 hover:text-red-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Pricing */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">Pricing (BDT ৳)</h3>
                {hasDiscount && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#DCFCE7] dark:bg-[#16A34A]/20 text-[#15803D] dark:text-[#22C55E] text-[11px] font-bold tabular-nums">
                    <Sparkles className="w-3 h-3" /> Save ৳{discountSave.toLocaleString()} / {discountPct}% OFF
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    Regular Price (৳) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={regularPrice}
                    onChange={(e) => {
                      setRegularPrice(e.target.value);
                      if (errors.regularPrice) setErrors((prev) => ({ ...prev, regularPrice: '' }));
                    }}
                    placeholder="3400"
                    className={`${inputCls(Boolean(errors.regularPrice))} font-mono tabular-nums`}
                  />
                  {errors.regularPrice && <p className="text-[11px] text-red-500 mt-1">{errors.regularPrice}</p>}
                </div>

                <div>
                  <label className={labelCls}>Sale / Discount Price (৳)</label>
                  <input
                    type="number"
                    min={1}
                    value={salePrice}
                    onChange={(e) => {
                      setSalePrice(e.target.value);
                      if (errors.salePrice) setErrors((prev) => ({ ...prev, salePrice: '' }));
                    }}
                    placeholder="Optional"
                    className={`${inputCls(Boolean(errors.salePrice) || saleExceedsRegular)} font-mono tabular-nums`}
                  />
                  {(errors.salePrice || saleExceedsRegular) && (
                    <p className="text-[11px] text-red-500 mt-1">
                      {errors.salePrice || 'Sale price cannot exceed Regular price.'}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className={`${labelCls} flex items-center gap-1.5`}>
                  <Lock className="w-3 h-3 text-slate-400" /> Cost Price (৳) — Private Only
                </label>
                <input
                  type="number"
                  min={0}
                  value={costPrice}
                  onChange={(e) => {
                    setCostPrice(e.target.value);
                    if (errors.costPrice) setErrors((prev) => ({ ...prev, costPrice: '' }));
                  }}
                  placeholder="Optional (hidden from customers)"
                  className={`${inputCls(Boolean(errors.costPrice))} font-mono tabular-nums`}
                />
                {profitMargin !== null && (
                  <p className={`text-[11px] mt-1 font-mono tabular-nums ${profitMargin >= 0 ? 'text-[#16A34A]' : 'text-red-500'}`}>
                    Est. Gross Margin: ৳{profitMargin.toLocaleString()} ({profitMarginPct}%)
                  </p>
                )}
              </div>
            </div>

            {/* 4. Inventory */}
            <div className={sectionCls}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">Inventory</h3>
                {Number.isFinite(stockNum) && stockQty !== '' && stockNum === 0 && (
                  <span className="px-2 py-0.5 rounded bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10px] font-bold uppercase">
                    Auto: Out of Stock
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    Stock Quantity <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={stockQty}
                    onChange={(e) => {
                      handleStockChange(e.target.value);
                      if (errors.stockQty) setErrors((prev) => ({ ...prev, stockQty: '' }));
                    }}
                    className={`${inputCls(Boolean(errors.stockQty))} font-mono tabular-nums`}
                  />
                  {errors.stockQty && <p className="text-[11px] text-red-500 mt-1">{errors.stockQty}</p>}
                </div>
                <div>
                  <label className={labelCls}>Low Stock Alert At</label>
                  <input
                    type="number"
                    min={0}
                    value={lowStockThreshold}
                    onChange={(e) => setLowStockThreshold(e.target.value)}
                    className={`${inputCls()} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>

            {/* 5. Expandable Variants Builder */}
            <div className="rounded-2xl bg-white dark:bg-[#0D2B1B] border border-slate-200 dark:border-[#1A3E2A] overflow-hidden">
              <button
                type="button"
                onClick={() => setVariantsOpen((o) => !o)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-left"
              >
                <span className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#16A34A]" /> Variants Builder
                  {variants.length > 0 && (
                    <span className="text-[11px] font-mono text-[#16A34A]">({variants.length})</span>
                  )}
                </span>
                {variantsOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
              </button>

              {variantsOpen && (
                <div className="px-5 pb-5 pt-2 border-t border-slate-100 dark:border-[#1A3E2A] space-y-3">
                  <p className="text-[11px] text-slate-500 dark:text-emerald-200/70">
                    Add Color, Wattage, Storage, or Length options with separate price adjustment (Δ ৳) and stock.
                  </p>
                  {variants.map((v, idx) => (
                    <div
                      key={v.localId}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#072114] border border-slate-200 dark:border-[#1E4630] space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2">
                        <select
                          value={v.attributeType}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, attributeType: e.target.value } : row)),
                            )
                          }
                          className={`${inputCls()} col-span-5 h-8 text-xs`}
                        >
                          <option value="Color">Color</option>
                          <option value="Wattage">Wattage</option>
                          <option value="Storage">Storage</option>
                          <option value="Length">Length</option>
                          <option value="Edition">Edition</option>
                        </select>
                        <input
                          placeholder="Label (e.g. Black / 65W)"
                          value={v.label}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, label: e.target.value } : row)),
                            )
                          }
                          className={`${inputCls()} col-span-6 h-8 text-xs`}
                        />
                        <button
                          type="button"
                          onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label="Remove variant"
                          className="col-span-1 h-8 flex items-center justify-center rounded text-slate-400 hover:text-red-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          placeholder="Variant SKU"
                          value={v.sku}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value.toUpperCase() } : row)),
                            )
                          }
                          className={`${inputCls()} h-8 text-[11px] font-mono`}
                        />
                        <input
                          type="number"
                          placeholder="Price Δ (৳)"
                          value={v.priceDelta}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, priceDelta: Number(e.target.value) } : row)),
                            )
                          }
                          className={`${inputCls()} h-8 text-[11px] font-mono`}
                        />
                        <input
                          type="number"
                          min={0}
                          placeholder="Stock"
                          value={v.stockQty}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, stockQty: Number(e.target.value) } : row)),
                            )
                          }
                          className={`${inputCls()} h-8 text-[11px] font-mono`}
                        />
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        {
                          localId: `nv-${Date.now()}-${prev.length}`,
                          attributeType: 'Color',
                          label: '',
                          sku: sku ? `${sku}-V${prev.length + 1}` : '',
                          priceDelta: 0,
                          stockQty: 5,
                        },
                      ])
                    }
                    className="w-full py-2 rounded-lg border border-dashed border-[#16A34A]/60 text-[#16A34A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#DCFCE7]/40 dark:hover:bg-[#163E28]/50"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Variant Option
                  </button>
                </div>
              )}
            </div>

            {/* 6. Warranty & Shipping */}
            <div className={sectionCls}>
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#16A34A]" /> Warranty & Shipping
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Warranty Type</label>
                  <select
                    value={warrantyType}
                    onChange={(e) => setWarrantyType(e.target.value)}
                    className={inputCls()}
                  >
                    <option value="Official Warranty">Official Warranty</option>
                    <option value="Seller Warranty">Seller Warranty</option>
                    <option value="Replacement Warranty">Replacement Warranty</option>
                    <option value="No Warranty">No Warranty</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Duration</label>
                  <select
                    value={warrantyDuration}
                    disabled={warrantyType === 'No Warranty'}
                    onChange={(e) => setWarrantyDuration(e.target.value)}
                    className={`${inputCls()} disabled:opacity-50`}
                  >
                    <option value="3 Months">3 Months</option>
                    <option value="6 Months">6 Months</option>
                    <option value="12 Months">1 Year</option>
                    <option value="18 Months">18 Months</option>
                    <option value="24 Months">2 Years</option>
                    <option value="36 Months">3 Years</option>
                    <option value="Lifetime">Lifetime</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={`${labelCls} flex items-center gap-1.5`}>
                  <Truck className="w-3.5 h-3.5 text-slate-400" /> Package Weight (kg)
                </label>
                <input
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g. 0.25"
                  className={`${inputCls()} font-mono`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="shrink-0 px-6 py-3.5 bg-white dark:bg-[#05190E] border-t border-slate-200 dark:border-[#1A3E2A] flex flex-wrap items-center justify-between gap-3">
        <span className="text-[11px] text-slate-500 dark:text-emerald-200/70">
          Fields marked <span className="text-red-500 font-bold">*</span> are required.
        </span>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-slate-300 dark:border-[#245339] text-slate-700 dark:text-emerald-100 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#0D2B1B]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit('draft')}
            className="px-4 py-2 rounded-lg bg-slate-200 dark:bg-[#163E28] text-slate-900 dark:text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save as Draft'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              handleSubmit(
                mode === 'admin'
                  ? stockNum === 0
                    ? 'out_of_stock'
                    : 'published'
                  : 'pending_approval',
              )
            }
            className="px-5 py-2 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-bold disabled:opacity-60 shadow-sm"
          >
            {saving
              ? 'Saving...'
              : mode === 'admin'
                ? isEditing
                  ? 'Save & Publish'
                  : 'Publish Product'
                : isEditing
                  ? 'Save & Submit for Approval'
                  : 'Submit for Approval'}
          </button>
        </div>
      </div>
    </div>
  );

  if (layout === 'modal') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4">
        <div className="fixed inset-0 bg-black/65 backdrop-blur-[2px]" onClick={onCancel} />
        {formContent}
      </div>
    );
  }

  return formContent;
}
