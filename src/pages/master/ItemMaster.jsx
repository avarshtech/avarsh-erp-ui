import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Card, Table, Button, Input, InputNumber, Select, Tag, Space, Modal, Form, Row, Col,
  Spin, App, Divider, Badge, Checkbox, Typography, Empty, Tooltip, Alert,
  Drawer, Descriptions, Skeleton, ConfigProvider,
} from 'antd';
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  CloseOutlined, SaveOutlined, ExclamationCircleOutlined, EyeOutlined,
  ClearOutlined, AppstoreOutlined, FileImageOutlined, CheckOutlined, LoadingOutlined,
} from '@ant-design/icons';
import { ActionButton } from '../../components/buttons';
import EmptyState from '../../components/EmptyState';
import {
  getItemMetaData, getItemById, createItem, updateItem, searchItems, deleteItem, getItemUsage, setItemActive,
} from '../../services/master/itemService';
import useServerList from '../../hooks/useServerList';
import { hasPermission } from '../../utils/permissions';
import PermissionGuard from '../../components/PermissionGuard';
import { COLOR_PALETTE, getColorHex } from '../../utils/colorConstants';
import { getPresetFactor, formatConversionLabel } from '../../utils/uomConversions';
import PantoneColorInput from '../../components/PantoneColorInput';
import PantoneColorSwatch from '../../components/PantoneColorSwatch';
import { isPantoneCode } from '../../services/core/pantoneService';
import FileUpload from '../../components/FileUpload';
import { uploadFile, deleteFile, getFilesByEntity, downloadFileAsBlob } from '../../services/core/fileService';
import dayjs from 'dayjs';

import { useStore } from '../../context/StoreContext';
import { useMasterAssistant } from './genie/masterGenieContext';
import UsageDetails from './UsageDetails';
import { removeVariant } from './item/itemVariants';
import { toastUnlessHandled } from '../../utils/apiError';
const { Text } = Typography;

const MODULE_ID = 'items';

// Helper function to convert string to camelCase
const toCamelCase = (str) => {
  if (!str) return '';
  if (str.includes(' ')) {
    return str
      .split(' ')
      .map((word, index) =>
        index === 0
          ? word.toLowerCase()
          : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
      )
      .join('');
  }
  return str.toLowerCase();
};

// The unit options for an item being edited: its type's units plus the item's own, so a unit
// saved before the type listed it (or picked on the costing sheet) shows by name, not by id.
const withItemUoms = (typeUoms, item) => {
  const options = [...(typeUoms || [])];
  [[item.uomId, item.uomSymbol, item.uomName], [item.secondaryUomId, item.secondaryUomSymbol, item.secondaryUomName]]
    .filter(([id]) => id != null && !options.some((u) => String(u.id) === String(id)))
    .forEach(([id, symbol, name]) => options.push({ id, symbol, name }));
  return options;
};

// Color Picker Component
const ColorPicker = ({ value, onChange, placeholder }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  
  const filteredColors = useMemo(() => {
    if (!search) return COLOR_PALETTE;
    return COLOR_PALETTE.filter((c) =>
      c.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [search]);
  
  const selectedColor = COLOR_PALETTE.find(
    (c) => c.name.toLowerCase() === (value || '').toLowerCase()
  );

  const handleSelect = (colorName) => {
    onChange(colorName);
    setOpen(false);
    setSearch('');
  };

  return (
    <Select
      open={open}
      onOpenChange={setOpen}
      value={value || undefined}
      placeholder={placeholder || 'Select Color'}
      allowClear
      onClear={() => onChange('')}
      style={{ width: '100%' }}
      popupRender={() => (
        <div style={{ padding: 8 }}>
          <Input name="searchColors"
            placeholder="Search colors..."
            prefix={<SearchOutlined />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 8 }}
          />
          <div style={{ maxHeight: 200, overflowY: 'auto' }}>
            {filteredColors.length > 0 ? (
              filteredColors.map((color) => (
                <div
                  key={color.name}
                  onClick={() => handleSelect(color.name)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 8px',
                    cursor: 'pointer',
                    borderRadius: 4,
                    background: value?.toLowerCase() === color.name.toLowerCase() ? '#e6f4ff' : 'transparent',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#f0f0f0'}
                  onMouseLeave={(e) => e.currentTarget.style.background = value?.toLowerCase() === color.name.toLowerCase() ? '#e6f4ff' : 'transparent'}
                >
                  <span
                    style={{
                      display: 'inline-block',
                      width: 20,
                      height: 20,
                      borderRadius: 4,
                      background: color.hex,
                      border: '1px solid rgba(0,0,0,0.15)',
                    }}
                  />
                  <span>{color.name}</span>
                </div>
              ))
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No colors found" />
            )}
          </div>
        </div>
      )}
      options={selectedColor ? [{ value: selectedColor.name, label: (
        <Space>
          <span
            style={{
              display: 'inline-block',
              width: 16,
              height: 16,
              borderRadius: 3,
              background: selectedColor.hex,
              border: '1px solid rgba(0,0,0,0.1)',
            }}
          />
          {selectedColor.name}
        </Space>
      ) }] : []}
    />
  );
};

// Saved variants leave with a classifier change on an item being edited: they are marked inactive and
// sent so the server retires them, instead of being dropped from the list and kept as they were.
const retireSavedVariants = (list) => list.filter((v) => v.id != null).map((v) => ({ ...v, isActive: false }));

const ITEM_FILTERS = { categoryId: '', subCategoryId: '', itemTypeId: '', status: '' };
const ITEM_LIST_OPTIONS = { defaultSort: { field: 'itemCode', order: 'descend' } };

// One page of items for the list's search, filters and order (the API is 0-based).
const fetchItemPage = async ({ page, size, search, sort, direction, categoryId, subCategoryId, itemTypeId, status }) => {
  const params = { page: page - 1, size, sort, direction };
  if (search) params.search = search;
  if (categoryId) params.categoryId = parseInt(categoryId);
  if (subCategoryId) params.subCategoryId = parseInt(subCategoryId);
  if (itemTypeId) params.itemTypeId = parseInt(itemTypeId);
  if (status === 'active') params.isActive = true;
  else if (status === 'inactive') params.isActive = false;
  const response = await searchItems(params);
  const data = response?.data || response || {};
  const items = Array.isArray(data) ? data : (data.content || []);
  return { content: items, totalElements: data.totalElements || items.length };
};

const ItemMaster = () => {
  const { message, modal } = App.useApp();
  // RBAC Permissions
  const canAdd = hasPermission(MODULE_ID, 'add');
  const canUpdate = hasPermission(MODULE_ID, 'update');
  const canDelete = hasPermission(MODULE_ID, 'delete');
  const canView = hasPermission(MODULE_ID, 'view');

  // List State: pages, sorts and filters on the server; a saved edit reloads the same page, so the row
  // stays where it was. The order with no column sorter is item code, newest first, as it always was.
  const list = useServerList(fetchItemPage, ITEM_FILTERS, 'Failed to load items', ITEM_LIST_OPTIONS);
  const {
    rows: filteredItems, loading, searchText: searchTerm, setSearchText: setSearchTerm,
    load: reloadItems, goToFirstPage, filters: listFilters, setFilter,
  } = list;

  // Filters (use global store for master lists)
  const { categories: storeCategories, subCategories: storeSubCategories, itemTypes: storeItemTypes, invalidateCache } = useStore();
  const [subcategories, setSubcategories] = useState([]);
  const [itemTypes, setItemTypes] = useState([]);
  const selectedCategory = listFilters.categoryId;
  const setSelectedCategory = setFilter('categoryId');
  const selectedSubcategory = listFilters.subCategoryId;
  const setSelectedSubcategory = setFilter('subCategoryId');
  const selectedItemType = listFilters.itemTypeId;
  const setSelectedItemType = setFilter('itemTypeId');
  const selectedStatus = listFilters.status;
  const setSelectedStatus = setFilter('status');

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [formReady, setFormReady] = useState(false);
  // View Drawer State
  const [viewDrawerVisible, setViewDrawerVisible] = useState(false);
  const [viewingItem, setViewingItem] = useState(null);
  // Per-variant image state for drawer: { variantId: 'loading' | blobUrl }
  const [drawerVariantImages, setDrawerVariantImages] = useState({});

  // Form State
  const [form] = Form.useForm();
  const [metaData, setMetaData] = useState([]);
  const [metaDataLoading, setMetaDataLoading] = useState(false);
  const [formCategories, setFormCategories] = useState([]);
  const [formSubcategories, setFormSubcategories] = useState([]);
  const [formItemTypes, setFormItemTypes] = useState([]);
  const [formAttributes, setFormAttributes] = useState([]);
  const [formUomOptions, setFormUomOptions] = useState([]);

  // Variants State
  const [variants, setVariants] = useState([]);
  const [activeVariantIndex, setActiveVariantIndex] = useState(0);
  const [duplicateVariantIndex, setDuplicateVariantIndex] = useState(null);
  // Which rule the highlighted variant broke: 'attributes' | 'name' — drives the inline message.
  const [duplicateReason, setDuplicateReason] = useState('attributes');
  const [variantImagesLoading, setVariantImagesLoading] = useState(false);

  const [selectedItemId, setSelectedItemId] = useState(null);
  // True while looking up whether an item already exists for the chosen classifier triple.
  const [existingLookupLoading, setExistingLookupLoading] = useState(false);

  const isEditMode = !!selectedItem;

  // Where the item being edited is used (GET /items/{id}/usage). A used item is locked: only Active
  // and new variants change, and its used variants keep their name and attributes. An unused item can
  // change anything. The fields stay locked until the answer arrives, and if it never does.
  const [usage, setUsage] = useState(null);
  const keyLocked = isEditMode && !(usage && !usage.inUse);
  const usedVariantIds = useMemo(() => new Set(usage?.usedVariantIds || []), [usage]);
  const isVariantLocked = (variant) => variant?.id != null && usedVariantIds.has(variant.id);
  const loadUsage = (itemId) => {
    setUsage(null);
    getItemUsage(itemId)
      .then((res) => setUsage(res?.data ?? res))
      .catch(() => setUsage({ inUse: true, usages: [], usedVariantIds: [], failed: true }));
  };

  // Resolve attribute value from variant/item attributes object
  const resolveAttributeValue = (attributesObj, attr) => {
    if (!attributesObj || typeof attributesObj !== 'object') return '';
    const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const attrName = normalize(attr.attributeName || attr.name || '');
    const attrCamel = normalize(toCamelCase(attr.attributeName || attr.name || ''));
    const idStr = String(attr.id);

    for (const k of Object.keys(attributesObj)) {
      const kn = normalize(k);
      if (kn === attrName || kn === attrCamel || kn === idStr) {
        const v = attributesObj[k];
        // Ensure we always return a string, not an object
        if (v && typeof v === 'object') return v.label || v.value || v.name || String(v);
        return v ?? '';
      }
    }

    if (attributesObj[attr.id] !== undefined) {
      const v = attributesObj[attr.id];
      if (v && typeof v === 'object') return v.label || v.value || v.name || String(v);
      return v;
    }
    return '';
  };

  // ──────────────────────────────────────────────────────
  // Variant Image Helpers
  // Image state is stored directly on variant objects using underscore-prefixed keys:
  //   _imageFile        : File | null       – pending upload
  //   _imagePreviewUrl  : string | null     – blob URL for preview
  //   _existingImage    : FileStorageDTO    – server-side file metadata
  //   _imageRemoved     : boolean           – mark existing image for deletion
  // These fields are never sent to the API (the payload builder skips them).
  // ──────────────────────────────────────────────────────

  const getVariantPreviewUrl = (variantIndex) => {
    const variant = variants[variantIndex];
    if (!variant || variant._imageRemoved) return null;
    return variant._imagePreviewUrl || null;
  };

  const getVariantFileName = (variantIndex) => {
    const variant = variants[variantIndex];
    if (!variant || variant._imageRemoved) return null;
    if (variant._imageFile) return variant._imageFile.name;
    if (variant._existingImage) return variant._existingImage.originalFilename;
    return null;
  };

  const getVariantFileType = (variantIndex) => {
    const variant = variants[variantIndex];
    if (!variant) return null;
    if (variant._imageFile) return variant._imageFile.type;
    if (variant._existingImage) return variant._existingImage.fileType;
    return null;
  };

  const getVariantFileSize = (variantIndex) => {
    const variant = variants[variantIndex];
    if (!variant) return null;
    if (variant._imageFile) return variant._imageFile.size;
    if (variant._existingImage) return variant._existingImage.fileSizeBytes;
    return null;
  };

  const handleVariantImageSelect = async (variantIndex, file) => {
    // Revoke the old preview URL if it was from a locally-selected File
    const old = variants[variantIndex];
    if (old?._imagePreviewUrl && old._imageFile) {
      URL.revokeObjectURL(old._imagePreviewUrl);
    }
    const previewUrl = URL.createObjectURL(file);

    const variantId = old?.id;

    if (variantId) {
      // Existing variant — upload immediately
      setVariants((prev) => {
        const updated = [...prev];
        updated[variantIndex] = {
          ...updated[variantIndex],
          _imageFile: null,
          _imagePreviewUrl: previewUrl,
          _imageRemoved: false,
          _imageUploading: true,
        };
        return updated;
      });

      try {
        const result = await uploadFile(file, {
          module: 'ITEM_VARIANT',
          entity: 'ITEM_VARIANT',
          entityId: variantId,
          fileCategory: 'IMAGE',
        });

        const uploaded = result?.data || result;
        // The old image goes only once the new one is stored: deleted first, a failed upload lost it (U297)
        if (old._existingImage?.fileId) {
          await deleteFile(old._existingImage.fileId).catch((err) =>
            console.error('Failed to delete old image:', err),
          );
        }
        setVariants((prev) => {
          const updated = [...prev];
          updated[variantIndex] = {
            ...updated[variantIndex],
            _existingImage: uploaded,
            _imageFile: null,
            _imagePreviewUrl: previewUrl,
            _imageRemoved: false,
            _imageUploading: false,
          };
          return updated;
        });
        message.success('Image uploaded successfully');
      } catch (err) {
        console.error('Failed to upload variant image:', err);
        toastUnlessHandled(message, err, 'Image upload failed. Please try again.');
        // Revert the preview
        URL.revokeObjectURL(previewUrl);
        setVariants((prev) => {
          const updated = [...prev];
          updated[variantIndex] = {
            ...updated[variantIndex],
            _imageFile: null,
            _imagePreviewUrl: old._existingImage ? old._imagePreviewUrl : null,
            _imageRemoved: false,
            _imageUploading: false,
          };
          return updated;
        });
      }
    } else {
      // New variant — stage locally, will upload after save
      setVariants((prev) => {
        const updated = [...prev];
        updated[variantIndex] = {
          ...updated[variantIndex],
          _imageFile: file,
          _imagePreviewUrl: previewUrl,
          _imageRemoved: false,
        };
        return updated;
      });
      setUnsavedChanges(true);
    }
  };

  const handleVariantImageRemove = async (variantIndex) => {
    const variant = variants[variantIndex];
    // Revoke blob URL to free memory
    if (variant?._imagePreviewUrl) {
      URL.revokeObjectURL(variant._imagePreviewUrl);
    }

    const hasExistingImage = !!variant?._existingImage?.fileId;
    const variantId = variant?.id;

    if (hasExistingImage && variantId) {
      // Existing variant with server image — delete immediately
      setVariants((prev) => {
        const updated = [...prev];
        updated[variantIndex] = {
          ...updated[variantIndex],
          _imageFile: null,
          _imagePreviewUrl: null,
          _imageRemoved: false,
          _existingImage: null,
          _imageUploading: true,
        };
        return updated;
      });

      try {
        await deleteFile(variant._existingImage.fileId);
        setVariants((prev) => {
          const updated = [...prev];
          updated[variantIndex] = {
            ...updated[variantIndex],
            _imageUploading: false,
          };
          return updated;
        });
        message.success('Image removed successfully');
      } catch (err) {
        console.error('Failed to delete variant image:', err);
        toastUnlessHandled(message, err, 'Failed to remove image. Please try again.');
        // Revert — re-download will be needed but at least restore the metadata
        setVariants((prev) => {
          const updated = [...prev];
          updated[variantIndex] = {
            ...updated[variantIndex],
            _existingImage: variant._existingImage,
            _imageUploading: false,
          };
          return updated;
        });
      }
    } else {
      // New variant or locally staged file — just clear locally
      setVariants((prev) => {
        const updated = [...prev];
        updated[variantIndex] = {
          ...updated[variantIndex],
          _imageFile: null,
          _imagePreviewUrl: null,
          _imageRemoved: !!updated[variantIndex]._existingImage,
        };
        return updated;
      });
      setUnsavedChanges(true);
    }
  };

  /**
   * Load existing images for variants that have server-side IDs.
   * Runs in the background after the form is rendered.
   */
  const loadVariantImages = async (rawVariants) => {
    const variantsWithIds = (rawVariants || []).filter((v) => v.id);
    if (variantsWithIds.length === 0) return;

    setVariantImagesLoading(true);

    const results = await Promise.all(
      variantsWithIds.map(async (v) => {
        try {
          const files = await getFilesByEntity('ITEM_VARIANT', v.id, { silent: true });
          const imageFile = (files || []).find((f) =>
            ['IMAGE', 'PHOTO'].includes(f.fileCategory),
          );
          if (!imageFile) return null;

          const blob = await downloadFileAsBlob(imageFile.fileId, { silent: true });
          const previewUrl = URL.createObjectURL(blob);
          return { variantId: v.id, imageFile, previewUrl };
        } catch (err) {
          console.error(`Failed to load image for variant ${v.id}:`, err);
          return null;
        }
      }),
    );

    setVariants((prev) =>
      prev.map((v) => {
        const result = results.find((r) => r?.variantId === v.id);
        if (result) {
          return {
            ...v,
            _existingImage: result.imageFile,
            _imagePreviewUrl: result.previewUrl,
          };
        }
        return v;
      }),
    );
    setVariantImagesLoading(false);
  };

  /**
   * After item save, upload new images and delete removed images.
   * savedVariants is the array returned by the API (same order as local variants).
   */
  /**
   * After item save, upload images for NEW variants only.
   * Existing variants already had their uploads/deletes handled immediately.
   * savedVariants is the array returned by the API (same order as local variants).
   */
  const processVariantImages = async (savedVariants) => {
    if (!savedVariants || savedVariants.length === 0) return;

    const fileOps = [];
    let uploadFailures = 0;

    for (let i = 0; i < variants.length; i++) {
      const local = variants[i];
      const saved = savedVariants[i];
      if (!saved || local.isActive === false) continue;

      // Skip variants that already had an ID before save —
      // their images were uploaded/deleted immediately on selection/removal.
      if (local.id) continue;

      // Upload staged image for newly created variants
      if (local._imageFile) {
        fileOps.push(
          uploadFile(local._imageFile, {
            module: 'ITEM_VARIANT',
            entity: 'ITEM_VARIANT',
            entityId: saved.id,
            fileCategory: 'IMAGE',
          }).catch(() => {
            uploadFailures++;
          }),
        );
      }
    }

    if (fileOps.length > 0) {
      await Promise.allSettled(fileOps);
    }

    if (uploadFailures > 0) {
      message.warning(
        `Item saved successfully, but ${uploadFailures} image upload${uploadFailures > 1 ? 's' : ''} failed. You can re-upload by editing the item.`,
      );
    }
  };

  // Fetch Item Metadata for Form
  const fetchMetaData = useCallback(async () => {
    setMetaDataLoading(true);
    try {
      const response = await getItemMetaData();
      let data = [];
      if (Array.isArray(response)) {
        data = response;
      } else if (response?.data && Array.isArray(response.data)) {
        data = response.data;
      } else if (response?.content && Array.isArray(response.content)) {
        data = response.content;
      }
      setMetaData(data);
      setFormCategories(data);
      return data;
    } catch (error) {
      console.error('Failed to fetch item metadata:', error);
      toastUnlessHandled(message, error, 'Failed to load form data');
      return [];
    } finally {
      setMetaDataLoading(false);
    }
  }, []);

  // Filter change handler — just update state; useEffect triggers fetch
  const handleFilterChange = (setter) => (value) => setter(value || '');

  // Scope the subcategory filter to the selected category (CR M-3).
  // When a category is chosen, only its subcategories are shown; clearing the
  // category restores the full list. A stale child selection is reset.
  useEffect(() => {
    const list = selectedCategory
      ? (storeSubCategories || []).filter((sc) => String(sc.categoryId) === String(selectedCategory))
      : (storeSubCategories || []);
    setSubcategories(list);
    if (selectedSubcategory && !list.some((sc) => String(sc.id) === String(selectedSubcategory))) {
      setSelectedSubcategory('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, storeSubCategories]);

  // Scope the item-type filter to the selected subcategory (CR M-3).
  useEffect(() => {
    const list = selectedSubcategory
      ? (storeItemTypes || []).filter((it) => String(it.subCategoryId) === String(selectedSubcategory))
      : (storeItemTypes || []);
    setItemTypes(list);
    if (selectedItemType && !list.some((it) => String(it.id) === String(selectedItemType))) {
      setSelectedItemType('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSubcategory, storeItemTypes]);

  // Load an existing item into the form. The server allows one item per
  // Category + Sub-Category + Item Type, so picking an occupied triple switches
  // the form into edit mode instead of failing the save with a duplicate error.
  const doApplySelectedItem = (item) => {
    if (!item) return;

    setSelectedItem(item);
    setSelectedItemId(item.id);
    loadUsage(item.id);
    form.setFieldsValue({
      categoryId: item.categoryId?.toString(),
      subCategoryId: item.subCategoryId?.toString(),
      itemTypeId: item.itemTypeId?.toString(),
      uomId: item.uomId?.toString(),
      secondaryUomId: item.secondaryUomId?.toString() || undefined,
      uomConversionFactor: item.uomConversionFactor != null ? Number(item.uomConversionFactor) : undefined,
      hsnCode: item.hsnCode || '',
      description: item.description || '',
      defaultAllowance: item.defaultAllowance != null ? Number(item.defaultAllowance) : undefined,
      isActive: item.isActive ?? true,
    });

    // Populate cascading dropdowns
    const categoryId = parseInt(item.categoryId);
    const subCategoryId = parseInt(item.subCategoryId);
    const itemTypeId = parseInt(item.itemTypeId);

    const category = metaData.find((c) => c.id === categoryId);
    if (category) {
      setFormSubcategories(category.subCategories || []);
      const subcategory = category.subCategories?.find((sc) => sc.id === subCategoryId);
      if (subcategory) {
        setFormItemTypes(subcategory.itemTypes || []);
        const itemType = subcategory.itemTypes?.find((it) => it.id === itemTypeId);
        if (itemType) {
          setFormAttributes(itemType.attributes || []);
          setFormUomOptions(withItemUoms(itemType.uoms, item));

          // Load variants
          if (item.variants && Array.isArray(item.variants) && item.variants.length > 0) {
            const loadedVariants = item.variants.map((variant) => {
              const variantObj = {
                id: variant.id,
                itemId: variant.itemId,
                variantName: variant.variantName || '',
                variantCode: variant.variantCode || '',
                isActive: variant.isActive ?? true,
              };
              if (variant.attributes && typeof variant.attributes === 'object') {
                (itemType.attributes || []).forEach((attr) => {
                  variantObj[attr.id] = resolveAttributeValue(variant.attributes, attr);
                });
              }
              return variantObj;
            });
            setVariants(loadedVariants);
            const firstActiveIdx = loadedVariants.findIndex((v) => v.isActive !== false);
            setActiveVariantIndex(firstActiveIdx >= 0 ? firstActiveIdx : 0);
          } else {
            setVariants([{ isActive: true, variantName: '' }]);
            setActiveVariantIndex(0);
          }
        }
      }
    }

    setUnsavedChanges(false);
  };

  // Look up the single item allowed for a Category + Sub-Category + Item Type triple.
  // Found -> load it for editing; not found -> stay in create mode.
  const lookupExistingItem = useCallback(
    async ({ categoryId, subCategoryId, itemTypeId }) => {
      if (!categoryId || !subCategoryId || !itemTypeId) return;
      setExistingLookupLoading(true);
      try {
        const res = await searchItems({
          categoryId: parseInt(categoryId),
          subCategoryId: parseInt(subCategoryId),
          itemTypeId: parseInt(itemTypeId),
          size: 1,
        });
        const existing = (res?.data?.content || res?.data || res?.content || [])[0];
        if (existing) {
          const full = await getItemById(existing.id);
          doApplySelectedItem(full?.data || full || existing);
          message.info('An item already exists for this combination — loaded it for editing.');
        }
      } catch (error) {
        console.error('Existing item lookup failed:', error);
      } finally {
        setExistingLookupLoading(false);
      }
    },
    // doApplySelectedItem is a stable render-scoped closure over form + metaData;
    // metaData is the only value that changes what it does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [metaData, form, message]
  );

  // Form Category Change Handler
  const handleFormCategoryChange = useCallback(
    (categoryId) => {
      form.setFieldsValue({
        subCategoryId: undefined,
        itemTypeId: undefined,
        uomId: undefined,
        secondaryUomId: undefined,
        uomConversionFactor: undefined,
      });
      setFormSubcategories([]);
      setFormItemTypes([]);
      setFormAttributes([]);
      setFormUomOptions([]);
      setVariants(retireSavedVariants);
      setActiveVariantIndex(0);

      if (categoryId) {
        const category = metaData.find((c) => c.id === parseInt(categoryId));
        if (category && category.subCategories) {
          setFormSubcategories(category.subCategories);
        }
      }
    },
    [metaData, form]
  );

  // Form Subcategory Change Handler
  const handleFormSubcategoryChange = useCallback(
    (subCategoryId) => {
      form.setFieldsValue({
        itemTypeId: undefined,
        uomId: undefined,
        secondaryUomId: undefined,
        uomConversionFactor: undefined,
      });
      setFormItemTypes([]);
      setFormAttributes([]);
      setFormUomOptions([]);
      setVariants(retireSavedVariants);
      setActiveVariantIndex(0);

      if (subCategoryId) {
        const subcategory = formSubcategories.find((sc) => sc.id === parseInt(subCategoryId));
        if (subcategory && subcategory.itemTypes) {
          setFormItemTypes(subcategory.itemTypes);
        }
      }
    },
    [formSubcategories, form]
  );

  // Form Item Type Change Handler
  const handleFormItemTypeChange = useCallback(
    (itemTypeId) => {
      form.setFieldsValue({
        uomId: undefined,
        secondaryUomId: undefined,
        uomConversionFactor: undefined,
      });
      setFormAttributes([]);
      setFormUomOptions([]);
      setVariants(retireSavedVariants);
      setActiveVariantIndex(0);

      if (itemTypeId) {
        const itemType = formItemTypes.find((it) => it.id === parseInt(itemTypeId));
        if (itemType) {
          setFormAttributes(itemType.attributes || []);
          setFormUomOptions(itemType.uoms || []);
          // Initialize with one empty variant
          const emptyVariant = { isActive: true, variantName: '' };
          (itemType.attributes || []).forEach((attr) => {
            emptyVariant[attr.id] = '';
          });
          // First, so it is the tab shown; an edited item's retired variants follow it.
          setVariants((prev) => [emptyVariant, ...prev]);
          setActiveVariantIndex(0);
        }
        // The classifier triple is now complete. Only one item may exist per
        // Category + Sub-Category + Item Type, so load the existing one for editing
        // rather than letting the user fill the form and hit a duplicate error on save.
        // An item being corrected stays itself; the server refuses a taken triple on save.
        if (!isEditMode) {
          lookupExistingItem({
            categoryId: form.getFieldValue('categoryId'),
            subCategoryId: form.getFieldValue('subCategoryId'),
            itemTypeId,
          });
        }
      }
    },
    [formItemTypes, form, lookupExistingItem, isEditMode]
  );

  // Open Add Modal
  const handleAdd = () => {
    if (!canAdd) {
      message.warning('You do not have permission to add items');
      return;
    }
    setSelectedItem(null);
    setSelectedItemId(null);
    form.resetFields();
    form.setFieldsValue({ isActive: true });
    setFormSubcategories([]);
    setFormItemTypes([]);
    setFormAttributes([]);
    setFormUomOptions([]);
    setVariants([]);
    setActiveVariantIndex(0);
    setDuplicateVariantIndex(null);
    setFormReady(false);
    setModalOpen(true);
    setUnsavedChanges(false);
    fetchMetaData().then(() => setFormReady(true));
  };

  // Open Edit Modal
  const handleEdit = (item) => {
    if (!canView && !canUpdate) {
      message.warning('You do not have permission to view item details');
      return;
    }
    setSelectedItem(item);
    setSelectedItemId(item.id);
    loadUsage(item.id);
    setFormReady(false);
    setModalOpen(true);
    setUnsavedChanges(false);
    fetchMetaData().then((metaDataList) => {
      initializeEditForm(item, metaDataList);
      setFormReady(true);
      // Load variant images in background after form is rendered
      if (item.variants && Array.isArray(item.variants) && item.variants.length > 0) {
        loadVariantImages(item.variants);
      }
    });
  };

  // Open View Drawer
  const handleView = (item) => {
    setViewingItem(item);
    setDrawerVariantImages({});
    setViewDrawerVisible(true);

    // Load variant images in background for the drawer (per-variant state)
    // Two-phase: first check which variants have images (metadata), then download blobs
    if (item.variants && Array.isArray(item.variants)) {
      const variantsWithIds = item.variants.filter((v) => v.id);
      if (variantsWithIds.length > 0) {
        // Phase 1: Fetch metadata for all variants to discover which have images
        variantsWithIds.forEach(async (v) => {
          try {
            const files = await getFilesByEntity('ITEM_VARIANT', v.id, { silent: true });
            const img = (files || []).find((f) => ['IMAGE', 'PHOTO'].includes(f.fileCategory));
            if (!img) return; // No image — no spinner, no entry

            // Phase 2: Only now mark this variant as loading (it has an image)
            setDrawerVariantImages((prev) => ({ ...prev, [v.id]: 'loading' }));

            const blob = await downloadFileAsBlob(img.fileId, { silent: true });
            const url = URL.createObjectURL(blob);
            setDrawerVariantImages((prev) => ({ ...prev, [v.id]: url }));
          } catch {
            // Failed — remove loading state if it was set
            setDrawerVariantImages((prev) => {
              const next = { ...prev };
              delete next[v.id];
              return next;
            });
          }
        });
      }
    }
  };

  // Initialize form for edit mode
  const initializeEditForm = (item, metaDataList = metaData) => {
    form.setFieldsValue({
      categoryId: item.categoryId?.toString(),
      subCategoryId: item.subCategoryId?.toString(),
      itemTypeId: item.itemTypeId?.toString(),
      uomId: item.uomId?.toString(),
      secondaryUomId: item.secondaryUomId?.toString() || undefined,
      uomConversionFactor: item.uomConversionFactor != null ? Number(item.uomConversionFactor) : undefined,
      hsnCode: item.hsnCode || '',
      description: item.description || '',
      defaultAllowance: item.defaultAllowance != null ? Number(item.defaultAllowance) : undefined,
      isActive: item.isActive ?? true,
    });

    // Populate cascading dropdowns from metadata
    const categoryId = parseInt(item.categoryId);
    const subCategoryId = parseInt(item.subCategoryId);
    const itemTypeId = parseInt(item.itemTypeId);

    const category = (metaDataList || []).find((c) => c.id === categoryId);
    if (category) {
      setFormSubcategories(category.subCategories || []);
      const subcategory = category.subCategories?.find((sc) => sc.id === subCategoryId);
      if (subcategory) {
        setFormItemTypes(subcategory.itemTypes || []);
        const itemType = subcategory.itemTypes?.find((it) => it.id === itemTypeId);
        if (itemType) {
          setFormAttributes(itemType.attributes || []);
          setFormUomOptions(withItemUoms(itemType.uoms, item));

          // Load variants
          if (item.variants && Array.isArray(item.variants) && item.variants.length > 0) {
            const loadedVariants = item.variants.map((variant) => {
              const variantObj = {
                id: variant.id,
                itemId: variant.itemId,
                // The server persists the raw user-entered name (no item-code prefix),
                // so it is shown as-is. variantCode is a server-generated SKU: read-only.
                variantName: variant.variantName || '',
                variantCode: variant.variantCode || '',
                isActive: variant.isActive ?? true,
              };

              // Map attributes from variant.attributes
              if (variant.attributes && typeof variant.attributes === 'object') {
                (itemType.attributes || []).forEach((attr) => {
                  variantObj[attr.id] = resolveAttributeValue(variant.attributes, attr);
                });
              }

              return variantObj;
            });
            setVariants(loadedVariants);
            const firstActiveIdx = loadedVariants.findIndex((v) => v.isActive !== false);
            setActiveVariantIndex(firstActiveIdx >= 0 ? firstActiveIdx : 0);
          } else {
            // No variants, create one from item attributes (legacy)
            const defaultVariant = { isActive: true, variantName: '' };
            itemType.attributes.forEach((attr) => {
              defaultVariant[attr.id] = resolveAttributeValue(item.attributes, attr);
            });
            setVariants([defaultVariant]);
            setActiveVariantIndex(0);
          }
        }
      }
    }
  };

  // Close Modal
  const doCloseModal = () => {
    // Only close the modal — cleanup happens in afterClose so the
    // user doesn't see form values disappear during the close animation.
    setModalOpen(false);
  };

  const handleAfterClose = () => {
    // Clean up blob URLs to prevent memory leaks
    variants.forEach((v) => {
      if (v._imagePreviewUrl) URL.revokeObjectURL(v._imagePreviewUrl);
    });
    setSelectedItem(null);
    setSelectedItemId(null);
    setUsage(null);
    form.resetFields();
    setVariants([]);
    setDuplicateVariantIndex(null);
    setDuplicateReason('attributes');
    setUnsavedChanges(false);
    setFormReady(false);
    setVariantImagesLoading(false);
  };

  const handleModalClose = () => {
    if (unsavedChanges) {
      modal.confirm({
        title: 'Unsaved changes',
        content: 'You have unsaved changes. Discard and close?',
        okText: 'Discard',
        cancelText: 'Continue Editing',
        onOk: () => doCloseModal(),
      });
      return;
    }
    doCloseModal();
  };

  // Variant Management
  // The variants section is on when the item type defines attributes — or when the item already
  // has variants: an existing item keeps showing them even if its type has no attributes, told
  // apart by name. A new item of an attribute-less type still gets none, as before.
  const hasVariantSection = formAttributes.length > 0 || variants.some((v) => v.id != null);

  const createEmptyVariant = useCallback(() => {
    const empty = { isActive: true, variantName: '' };
    formAttributes.forEach((attr) => {
      empty[attr.id] = '';
    });
    return empty;
  }, [formAttributes]);

  // Update a non-attribute field on a variant (currently variantName).
  const updateVariantField = (variantIndex, field, value) => {
    setUnsavedChanges(true);
    setVariants((prev) => {
      const updated = [...prev];
      updated[variantIndex] = { ...updated[variantIndex], [field]: value };
      return updated;
    });
  };

  const handleVariantAttributeChange = (variantIndex, attributeId, value) => {
    setDuplicateVariantIndex(null);
    setUnsavedChanges(true);
    setVariants((prev) => {
      const updated = [...prev];
      updated[variantIndex] = { ...updated[variantIndex], [attributeId]: value };
      return updated;
    });
  };

  const addVariant = () => {
    const activeVariants = variants.filter((v) => v.isActive !== false);
    if (activeVariants.length > 0) {
      const currentVariant = variants[activeVariantIndex];
      if (formAttributes.length === 0) {
        if ((currentVariant?.variantName || '').trim().length < 5) {
          message.warning('Name this variant (at least 5 characters) before adding another');
          return;
        }
      } else {
        const hasAnyValue = formAttributes.some(
          (attr) => currentVariant[attr.id] && currentVariant[attr.id].toString().trim() !== ''
        );
        if (!hasAnyValue) {
          message.warning('Please fill at least one attribute before adding a new variant');
          return;
        }
      }
    }
    const newVariant = createEmptyVariant();
    setVariants((prev) => [...prev, newVariant]);
    setActiveVariantIndex(variants.length);
    setUnsavedChanges(true);
  };

  const deleteVariant = (indexToDelete) => {
    const activeCount = variants.filter((v) => v.isActive !== false).length;
    if (activeCount <= 1) {
      message.warning('At least one variant is required');
      return;
    }

    const variantToDelete = variants[indexToDelete];

    // Clean up blob URL for hard-deleted variants
    if (!variantToDelete.id && variantToDelete._imagePreviewUrl) {
      URL.revokeObjectURL(variantToDelete._imagePreviewUrl);
    }

    // A saved variant is marked inactive, an unsaved one dropped; the next tab is found in the new list
    const { variants: next, activeIndex } = removeVariant(variants, indexToDelete);
    setVariants(next);

    setUnsavedChanges(true);

    setDuplicateVariantIndex(null);

    if (activeIndex >= 0) {
      setActiveVariantIndex(activeIndex);
    }
  };

  const checkDuplicateVariants = () => {
    // With no attributes every pair would "match"; names alone tell those variants apart.
    if (formAttributes.length === 0) return { isDuplicate: false, index1: -1, index2: -1 };
    const activeVariants = variants
      .map((v, idx) => ({ variant: v, originalIndex: idx }))
      .filter((item) => item.variant.isActive !== false);

    for (let i = 0; i < activeVariants.length; i++) {
      for (let j = i + 1; j < activeVariants.length; j++) {
        const v1 = activeVariants[i].variant;
        const v2 = activeVariants[j].variant;
        const allSame = formAttributes.every((attr) => {
          const val1 = (v1[attr.id] || '').toString().trim().toLowerCase();
          const val2 = (v2[attr.id] || '').toString().trim().toLowerCase();
          return val1 === val2;
        });
        if (allSame) {
          return {
            isDuplicate: true,
            index1: activeVariants[i].originalIndex,
            index2: activeVariants[j].originalIndex,
          };
        }
      }
    }
    return { isDuplicate: false, index1: -1, index2: -1 };
  };

  // Watch category to conditionally require secondary UOM for fabric items
  const watchedCategoryId = Form.useWatch('categoryId', form);
  const isFabricCategory = useMemo(() => {
    if (!watchedCategoryId) return false;
    const cat = metaData.find((c) => c.id === parseInt(watchedCategoryId));
    return cat?.name?.toLowerCase().includes('fabric') || false;
  }, [watchedCategoryId, metaData]);

  // Item identity is derived server-side as "Category / Sub-Category / Item Type"
  // (mst_items.item_name was dropped in the Item Master refactor). Mirror it here so the
  // user sees exactly the name the rest of the system will show.
  const watchedSubCategoryId = Form.useWatch('subCategoryId', form);
  const watchedItemTypeId = Form.useWatch('itemTypeId', form);
  const watchedUomId = Form.useWatch('uomId', form);
  const watchedSecondaryUomId = Form.useWatch('secondaryUomId', form);

  const derivedItemName = useMemo(() => {
    const names = [
      formCategories.find((c) => String(c.id) === String(watchedCategoryId))?.name,
      formSubcategories.find((s) => String(s.id) === String(watchedSubCategoryId))?.name,
      formItemTypes.find((t) => String(t.id) === String(watchedItemTypeId))?.name,
    ];
    return names.filter(Boolean).join(' / ');
  }, [watchedCategoryId, watchedSubCategoryId, watchedItemTypeId, formCategories, formSubcategories, formItemTypes]);

  const uomSymbolById = useCallback(
    (id) => {
      const opt = formUomOptions.find((o) => String(o.id ?? o.value) === String(id));
      return opt?.symbol || opt?.name || '';
    },
    [formUomOptions]
  );

  // A UOM conversion only exists when a secondary UOM is set and differs from the primary
  // (e.g. buy in Gross, consume in Pieces). Mirrors ItemService.resolveConversionFactor.
  const needsUomConversion = useMemo(
    () => !!watchedSecondaryUomId && String(watchedSecondaryUomId) !== String(watchedUomId),
    [watchedSecondaryUomId, watchedUomId]
  );

  // Suggest the standard factor whenever either UOM changes (1 grs = 144 pcs, 1 m = 100 cm).
  // Only pairs that are fixed by definition are pre-filled; the user can always overwrite,
  // and pairs that genuinely vary per supplier (cone > m) are deliberately left blank.
  const handleUomPairChange = useCallback(() => {
    const uomId = form.getFieldValue('uomId');
    const secondaryUomId = form.getFieldValue('secondaryUomId');
    if (!secondaryUomId || String(uomId) === String(secondaryUomId)) {
      form.setFieldValue('uomConversionFactor', undefined);
      return;
    }
    const preset = getPresetFactor(uomSymbolById(uomId), uomSymbolById(secondaryUomId));
    form.setFieldValue('uomConversionFactor', preset ?? undefined);
  }, [form, uomSymbolById]);

  // ── Variant name helpers ──
  // Server compares names case-insensitively with whitespace collapsed; mirror that exactly.
  const normalizeVariantName = useCallback(
    (raw) => (raw || '').trim().replace(/\s+/g, ' ').toLowerCase(),
    [],
  );

  // Label used in validation messages; unnamed variants fall back to their tab position.
  const effectiveVariantName = useCallback(
    (variant, activePosition) => (variant?.variantName || '').trim() || `Variant ${activePosition}`,
    [],
  );

  // Index of the first active variant whose name repeats an earlier one, or -1.
  const findDuplicateVariantNameIndex = useCallback(() => {
    const seen = new Map();
    let activePosition = 0;
    for (let i = 0; i < variants.length; i++) {
      if (variants[i].isActive === false) continue;
      activePosition += 1;
      const key = normalizeVariantName(effectiveVariantName(variants[i], activePosition));
      if (seen.has(key)) return i;
      seen.set(key, i);
    }
    return -1;
  }, [variants, normalizeVariantName, effectiveVariantName]);

  // Form Submit
  const handleSubmit = async (values) => {
    // Validation
    const activeVariants = variants.filter((v) => v.isActive !== false);
    if (hasVariantSection && activeVariants.length === 0) {
      message.error('At least one variant is required');
      return;
    }

    // Variant validations apply only when the variants section is shown (hasVariantSection).
    // Without that gate, the default empty variant of a new attribute-less item failed the
    // name rule and silently blocked its save, with an error about a field nobody could see.

    // Validate variant name length — mirrors the server rule so users get inline feedback
    // instead of a 400. Uniqueness is checked below, where the offending tab is highlighted.
    for (let i = 0; hasVariantSection && i < variants.length; i++) {
      const variant = variants[i];
      if (variant.isActive === false) continue;
      if ((variant.variantName || '').trim().length < 5) {
        message.error('Variant name is required and must be at least 5 characters');
        setActiveVariantIndex(i);
        return;
      }
    }

    // Validate variant attributes
    let attrActivePosition = 0;
    for (let i = 0; i < variants.length; i++) {
      const variant = variants[i];
      if (variant.isActive === false) continue;
      attrActivePosition += 1;
      const variantLabel = effectiveVariantName(variant, attrActivePosition);
      for (const attr of formAttributes) {
        if (!variant[attr.id] || variant[attr.id].toString().trim() === '') {
          message.error(`${attr.attributeName} is required in "${variantLabel}"`);
          setActiveVariantIndex(i);
          return;
        }
      }
    }

    // Validate variant name length: at least 5 characters (special chars allowed).
    for (let i = 0; hasVariantSection && i < variants.length; i++) {
      const variant = variants[i];
      if (variant.isActive === false) continue;
      const enteredName = (variant.variantName || '').trim();
      if (enteredName.length < 5) {
        message.error('Variant name must be at least 5 characters');
        setActiveVariantIndex(i);
        return;
      }
    }

    // Check for duplicate variants (attributes)
    const duplicateCheck = checkDuplicateVariants();
    if (duplicateCheck.isDuplicate) {
      setDuplicateReason('attributes');
      setDuplicateVariantIndex(duplicateCheck.index2);
      setActiveVariantIndex(duplicateCheck.index2);
      message.error('Duplicate variant detected. Please update at least one attribute.');
      return;
    }

    // Check for duplicate variant names (case-insensitive, whitespace-normalized)
    const dupNameIndex = findDuplicateVariantNameIndex();
    if (dupNameIndex !== -1) {
      setDuplicateReason('name');
      setDuplicateVariantIndex(dupNameIndex);
      setActiveVariantIndex(dupNameIndex);
      message.error('Duplicate variant name. Each variant must have a unique name.');
      return;
    }

    // Check permissions
    const isUpdateOperation = isEditMode || !!selectedItemId;
    if (isUpdateOperation && !canUpdate) {
      message.warning('You do not have permission to update items');
      return;
    }
    if (!isUpdateOperation && !canAdd) {
      message.warning('You do not have permission to add items');
      return;
    }

    setSubmitting(true);
    try {
      // Build variants payload
      const variantsPayload = variants.map((variant) => {
        const isActive = variant.isActive ?? true;
        const attributeObject = {};
        formAttributes.forEach((attr) => {
          attributeObject[toCamelCase(attr.attributeName)] = variant[attr.id] || '';
        });

        // variantCode is server-generated and immutable — never sent back.
        const variantObj = {
          variantName: (variant.variantName || '').trim(),
          attributes: attributeObject,
          isActive,
        };

        if (variant.id !== undefined && variant.id !== null) {
          variantObj.id = variant.id;
        }

        if (isUpdateOperation && selectedItemId && variant.id === undefined) {
          variantObj.itemId = parseInt(selectedItemId);
        }
        if (variant.itemId !== undefined && variant.itemId !== null) {
          variantObj.itemId = variant.itemId;
        }

        return variantObj;
      });

      // itemName is derived server-side from the classifier triple and ignored on write.
      const payload = {
        categoryId: parseInt(values.categoryId),
        subCategoryId: parseInt(values.subCategoryId),
        itemTypeId: parseInt(values.itemTypeId),
        uomId: parseInt(values.uomId),
        secondaryUomId: values.secondaryUomId ? parseInt(values.secondaryUomId) : null,
        secondaryUomName: values.secondaryUomId
          ? formUomOptions.find((opt) => opt.id.toString() === values.secondaryUomId.toString())?.name || null
          : null,
        // Only meaningful when the secondary UOM differs from the primary; null otherwise.
        uomConversionFactor: needsUomConversion ? values.uomConversionFactor : null,
        hsnCode: values.hsnCode,
        description: values.description || null,
        defaultAllowance: values.defaultAllowance,
        // Add mode does not render the Active checkbox, so values.isActive is absent there.
        isActive: isEditMode ? values.isActive : true,
        // No variants section → nothing to send. Without this gate the default empty variant
        // of a new attribute-less item leaked into the payload and the server 400ed on its name.
        variants: hasVariantSection ? variantsPayload : [],
      };

      let response;
      if (isUpdateOperation) {
        response = await updateItem(parseInt(selectedItemId || selectedItem?.id), { ...payload, version: selectedItem?.version });
        message.success('Item updated successfully');
      } else {
        // Remove itemCode/itemId from variants for new items. Built from
        // payload.variants (not the raw array) so the no-attributes gate above holds.
        payload.variants = payload.variants.map((v) => {
          const { itemCode, itemId, ...rest } = v;
          return rest;
        });
        response = await createItem(payload);
        message.success('Item created successfully');
      }

      // Process variant image uploads/deletions.
      // The API returns saved variants (with IDs) in the same order as submitted.
      // Only new variants (without IDs) may have pending staged images
      const hasPendingImages = variants.some((v) => !v.id && v._imageFile);
      if (hasPendingImages) {
        const savedItem = response?.data || response;
        const savedVariants = savedItem?.variants || [];
        try {
          await processVariantImages(savedVariants);
        } catch (imgErr) {
          console.error('Some image operations failed:', imgErr);
          message.warning('Item saved, but some image operations failed.');
        }
      }

      // Close directly after successful save to avoid triggering the
      // unsaved-changes confirmation (doCloseModal clears the flag).
      doCloseModal();
      // Invalidate cache and refresh items list so the table reflects latest data
      try {
        invalidateCache && invalidateCache('items');
      } catch {
        // Cache invalidation is best-effort; the refetch below is the real refresh.
      }
      // An edited item keeps its place: same page, same order. A new one goes to page 1, as before.
      if (isUpdateOperation || list.pagination.current === 1) reloadItems();
      else goToFirstPage();
    } catch (error) {
      // Error toast already shown by axiosInstance interceptor
      console.error('Failed to save item:', error);
    } finally {
      setSubmitting(false);
    }
  };

  // Delete an item nothing uses; a used one is offered Inactivate instead (the server refuses its delete).
  const handleDeleteRequest = async (record) => {
    let info;
    try {
      const res = await getItemUsage(record.id);
      info = res?.data ?? res;
    } catch {
      return; // The interceptor has shown the error.
    }
    const refresh = () => {
      invalidateCache?.('items');
      reloadItems();
    };
    if (info?.inUse) {
      // The documents by the numbers their own lists show, so they can be found and dealt with first.
      const where = (
        <>
          <div>It is used in:</div>
          <UsageDetails details={info.details} />
        </>
      );
      if (record.isActive === false) {
        modal.info({
          title: `${record.itemCode} cannot be deleted`,
          width: 560,
          content: <>{where}<div>Delete or change those first. It is already inactive.</div></>,
        });
        return;
      }
      modal.confirm({
        title: `${record.itemCode} cannot be deleted`,
        width: 560,
        content: <>{where}<div>Delete or change those first, or inactivate the item now.</div></>,
        okText: 'Inactivate',
        cancelText: 'Cancel',
        onOk: async () => {
          try {
            await setItemActive(record.id, false);
            message.success(`${record.itemCode} inactivated`);
            doCloseModal();
            refresh();
          } catch {
            // The interceptor has shown the error.
          }
        },
      });
      return;
    }
    modal.confirm({
      title: `Delete ${record.itemCode}?`,
      content: 'Nothing uses this item. It and its variants will be deleted permanently.',
      okText: 'Delete',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          await deleteItem(record.id);
          message.success(`${record.itemCode} deleted`);
          doCloseModal();
          refresh();
        } catch {
          // The interceptor has shown the error.
        }
      },
    });
  };

  // Render Attribute Field
  const renderAttributeField = (attr, variantIndex) => {
    const variant = variants[variantIndex] || {};
    const value = variant[attr.id] || '';
    const type = (attr.dataType || '').toString().trim().toLowerCase();
    const attrNameLower = (attr.attributeName || '').toLowerCase();
    const isColorAttribute = attrNameLower.includes('color') || attrNameLower.includes('colour');

    const handleChange = (newValue) => {
      handleVariantAttributeChange(variantIndex, attr.id, newValue);
    };

    if (isColorAttribute) {
      return <PantoneColorInput value={value} onChange={handleChange} placeholder={`Enter ${attr.attributeName} code`} />;
    }

    switch (type) {
      case 'number':
        return (
          <Input name={attr.attributeName}
            placeholder={`Enter ${attr.attributeName}`}
            value={value}
            onChange={(e) => {
              const filtered = e.target.value.replace(/[^0-9.]/g, '');
              handleChange(filtered);
            }}
          />
        );
      case 'text':
      case 'string':
        return (
          <Input name={attr.attributeName}
            placeholder={`Enter ${attr.attributeName}`}
            value={value}
            onChange={(e) => {
              // Allow letters, numbers, spaces, hyphen and percent sign for text attributes
              const filtered = e.target.value.replace(/[^a-zA-Z0-9\s%-]/g, '');
              handleChange(filtered);
            }}
          />
        );
      default:
        return (
          <Input name={attr.attributeName}
            placeholder={`Enter ${attr.attributeName}`}
            value={value}
            onChange={(e) => {
              const filtered = e.target.value.replace(/[^a-zA-Z0-9\s-]/g, '');
              handleChange(filtered);
            }}
          />
        );
    }
  };

  // Clear Filters
  const clearFilters = list.resetFilters;

  // Table columns
  const columns = [
    {
      title: 'Item Code',
      dataIndex: 'itemCode',
      width: 140,
      render: (text, record) => (
        <Button type="link" onClick={() => handleView(record)} style={{ padding: 0 }}>
          <Tag>{text}</Tag>
        </Button>
      ),
    },
    {
      title: 'Category',
      dataIndex: 'categoryName',
      width: 150,
      responsive: ['lg'],
    },
    {
      title: 'Subcategory',
      dataIndex: 'subCategoryName',
      width: 150,
      responsive: ['xl'],
    },
    {
      title: 'Item Type',
      dataIndex: 'itemTypeName',
      width: 140,
      responsive: ['xl'],
    },
    {
      title: 'UOM',
      dataIndex: 'uomName',
      width: 140,
      render: (uomName, record) => {
        const conversion = formatConversionLabel(
          record.uomSymbol || uomName,
          record.secondaryUomSymbol,
          record.uomConversionFactor
        );
        return (
          <div>
            <div>{uomName || '-'}</div>
            {conversion && (
              <Text type="secondary" style={{ fontSize: 11 }}>{conversion}</Text>
            )}
          </div>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      width: 90,
      render: (isActive) => (
        <Tag color={isActive ? 'success' : 'default'}>{isActive ? 'Active' : 'Inactive'}</Tag>
      ),
    },
    {
      title: 'Created',
      dataIndex: 'createdAt',
      width: 110,
      sorter: true,
      render: (date) => (date ? dayjs(date).format('DD/MM/YYYY') : '-'),
    },
    ...((canView || canUpdate || canDelete)
      ? [
          {
            title: 'Actions',
            key: 'actions',
            width: 130,
            fixed: 'right',
            render: (_, record) => (
              <Space size="small">
                {canView && (
                  <ActionButton action="view" onClick={() => handleView(record)} />
                )}
                {canUpdate && (
                  <ActionButton action="edit" onClick={() => handleEdit(record)} />
                )}
                {canDelete && (
                  <ActionButton action="delete" onClick={() => handleDeleteRequest(record)} />
                )}
              </Space>
            ),
          },
        ]
      : []),
  ];

  // Active variants for display
  const activeVariantsWithIndex = variants
    .map((v, idx) => ({ variant: v, originalIndex: idx }))
    .filter((item) => item.variant.isActive !== false);

  // Laya AI on the Master Data page (see ./genie). It searches and opens items; new items go
  // through its New material card (find-or-create), never by filling this form.
  useMasterAssistant({
    rows: filteredItems, columns, searchText: searchTerm, search: setSearchTerm,
    openNew: canAdd ? handleAdd : undefined, openRecord: handleEdit, close: doCloseModal,
    isOpen: modalOpen, recordId: selectedItemId ?? null,
    form, fillable: false, refresh: reloadItems,
  });

  return (
    <div className="animate-fade-in-up">
      <Card
        title={
          <div>
            <Space>
              <AppstoreOutlined />
              <span style={{ fontSize: 16, fontWeight: 600 }}>Item Master</span>
            </Space>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Purchase Order</div>
          </div>
        }
        extra={
          <PermissionGuard module={MODULE_ID} operation="add">
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              Add Item
            </Button>
          </PermissionGuard>
        }
      >
        {/* Filters */}
        <div style={{ marginBottom: 16 }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} sm={12} md={6} lg={4}>
              <Input name="searchItems"
                placeholder="Search items..."
                prefix={<SearchOutlined />}
                allowClear
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </Col>
            <Col xs={24} sm={12} md={6} lg={4}>
              <Select
                placeholder="All Categories"
                allowClear
                style={{ width: '100%' }}
                value={selectedCategory || undefined}
                onChange={handleFilterChange(setSelectedCategory)}
                options={(storeCategories || []).map((cat) => ({ value: cat.id.toString(), label: cat.name }))}
              />
            </Col>
            <Col xs={24} sm={12} md={6} lg={4}>
              <Select
                placeholder="All Subcategories"
                allowClear
                style={{ width: '100%' }}
                value={selectedSubcategory || undefined}
                onChange={handleFilterChange(setSelectedSubcategory)}
                options={(subcategories || []).map((sc) => ({ value: sc.id.toString(), label: sc.name }))}
              />
            </Col>
            <Col xs={24} sm={12} md={6} lg={4}>
              <Select
                placeholder="All Item Types"
                allowClear
                style={{ width: '100%' }}
                value={selectedItemType || undefined}
                onChange={handleFilterChange(setSelectedItemType)}
                options={(itemTypes || []).map((it) => ({ value: it.id.toString(), label: it.name }))}
              />
            </Col>
            <Col xs={24} sm={12} md={6} lg={3}>
              <Select
                placeholder="All Status"
                allowClear
                style={{ width: '100%' }}
                value={selectedStatus || undefined}
                onChange={handleFilterChange(setSelectedStatus)}
                options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]}
              />
            </Col>
            <Col>
              <Button icon={<ClearOutlined />} onClick={clearFilters}>
                Clear
              </Button>
            </Col>
          </Row>
        </div>

        {/* Table */}
        <Table
          dataSource={filteredItems}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{
            ...list.pagination,
            total: list.total,
            showSizeChanger: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} items`,
          }}
          onChange={list.onTableChange}
          scroll={{ x: 1000 }}
          size="small"
          locale={{
            emptyText: (
              <EmptyState
                title="No items found"
                description="Add your first item to get started"
                actionLabel={canAdd ? 'Add Item' : undefined}
                onAction={canAdd ? handleAdd : undefined}
              />
            ),
          }}
        />
      </Card>

      {/* Item Form Modal */}
      <Modal
        title={isEditMode ? `Edit Item - ${selectedItem?.itemCode || ''}` : 'Add Item'}
        open={modalOpen}
        onCancel={handleModalClose}
        afterClose={handleAfterClose}
        width={'80vw'}
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <div>
              {isEditMode && canDelete && (
                <Tooltip title={usage?.inUse ? 'A used item cannot be deleted. Untick Active to inactivate it.' : undefined}>
                  <Button danger icon={<DeleteOutlined />} disabled={!usage || usage.inUse} onClick={() => handleDeleteRequest(selectedItem)}>
                    Delete
                  </Button>
                </Tooltip>
              )}
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              <Button onClick={handleModalClose} icon={<CloseOutlined />}>
                Cancel
              </Button>
              {(isEditMode ? canUpdate : canAdd) && (
                <Button type="primary" onClick={() => form.submit()} loading={submitting} disabled={!formReady || (isEditMode && !unsavedChanges)} icon={<SaveOutlined />}>
                  {isEditMode ? 'Update' : 'Save'}
                </Button>
              )}
            </div>
          </div>
        }
        destroyOnHidden
        centered
        styles={{ body: { maxHeight: 'calc(100vh - 200px)', overflowY: 'auto', overflowX: 'hidden', paddingLeft: 24, paddingRight: 24, paddingBottom: 24 } }}
      >
        {!formReady ? (
          <div style={{ padding: '16px 0' }}>
            {/* Row 1: Category + Subcategory */}
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 80, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 100, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
            </Row>
            {/* Row 2: Item Type + Item Name */}
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 80, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 90, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
            </Row>
            {/* Row 3: Primary UOM + Secondary UOM + HSN Code + Allowance */}
            <Row gutter={16}>
              <Col xs={24} sm={12} md={6}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 100, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 120, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 80, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
              <Col xs={24} sm={12} md={6}>
                <div style={{ marginBottom: 24 }}>
                  <div style={{ marginBottom: 8, height: 22 }}><Skeleton.Input active size="small" style={{ width: 90, height: 16 }} /></div>
                  <Skeleton.Input active block style={{ height: 32 }} />
                </div>
              </Col>
            </Row>
            {/* Row 4: Active checkbox */}
            <div style={{ marginBottom: 24 }}>
              <Skeleton.Input active size="small" style={{ width: 100, height: 22 }} />
            </div>
            {/* Row 5: Variants section placeholder */}
            <div style={{ background: 'var(--card-bg)', borderRadius: 8, padding: 16 }}>
              <Skeleton.Input active size="small" style={{ width: 140, height: 20, marginBottom: 16 }} />
              <Row gutter={16}>
                <Col xs={24} md={8}>
                  <Skeleton.Input active block style={{ height: 32, marginBottom: 12 }} />
                </Col>
                <Col xs={24} md={8}>
                  <Skeleton.Input active block style={{ height: 32, marginBottom: 12 }} />
                </Col>
                <Col xs={24} md={8}>
                  <Skeleton.Input active block style={{ height: 32, marginBottom: 12 }} />
                </Col>
              </Row>
              <Skeleton.Image active style={{ width: 120, height: 120, marginTop: 8 }} />
            </div>
          </div>
        ) : (
          <Form form={form} layout="vertical" onFinish={handleSubmit} onValuesChange={() => setUnsavedChanges(true)}>
            {isEditMode && usage?.inUse && (
              <Alert
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
                title={usage.failed ? 'Could not check where this item is used, so it is locked' : 'This item is used in:'}
                description={(
                  <>
                    <UsageDetails details={usage.details} />
                    Only new variants and Active can be changed, and variants already used keep their name and
                    attributes. To delete the item, delete or change those documents first; or untick Active to
                    inactivate it.
                  </>
                )}
              />
            )}
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="categoryId"
                  label="Category"
                  rules={[{ required: true, message: 'Category is required' }]}
                >
                  <Select
                    placeholder="Select Category"
                    onChange={handleFormCategoryChange}
                    loading={metaDataLoading}
                    disabled={keyLocked}
                    showSearch={{ filterOption: (input, option) => String(option?.label ?? '').toLowerCase().includes(String(input).toLowerCase()) }}
                    options={formCategories.map((cat) => ({ value: String(cat.id ?? ''), label: String(cat.name ?? '') }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="subCategoryId"
                  label="Subcategory"
                  rules={[{ required: true, message: 'Subcategory is required' }]}
                >
                  <Select
                    placeholder="Select Subcategory"
                    onChange={handleFormSubcategoryChange}
                    loading={metaDataLoading}
                    showSearch={{ filterOption: (input, option) => String(option?.label ?? '').toLowerCase().includes(String(input).toLowerCase()) }}
                    disabled={keyLocked || !form.getFieldValue('categoryId')}
                    options={formSubcategories.map((sc) => ({ value: String(sc.id ?? ''), label: String(sc.name ?? '') }))}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="itemTypeId"
                  label="Item Type"
                  rules={[{ required: true, message: 'Item Type is required' }]}
                >
                  <Select
                    placeholder="Select Item Type"
                    onChange={handleFormItemTypeChange}
                    loading={metaDataLoading}
                    showSearch={{ filterOption: (input, option) => String(option?.label ?? '').toLowerCase().includes(String(input).toLowerCase()) }}
                    disabled={keyLocked || !form.getFieldValue('subCategoryId')}
                    options={formItemTypes
                      .filter((it) => it.isActive !== false || it.id === selectedItem?.itemTypeId)
                      .map((it) => ({ value: String(it.id ?? ''), label: String(it.name ?? '') }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  label="Item Name"
                  tooltip="Derived from Category / Sub-Category / Item Type. Only one item may exist per combination."
                >
                  <Input name="itemName"
                    value={derivedItemName}
                    readOnly
                    variant="filled"
                    placeholder="Select Category, Subcategory and Item Type"
                    suffix={existingLookupLoading ? <LoadingOutlined spin style={{ color: 'var(--text-tertiary)' }} /> : null}
                  />
                </Form.Item>
              </Col>
            </Row>

            {/* UOM group — purchase unit, consumption unit, and the factor that links them */}
            <Row gutter={16}>
              <Col xs={24} sm={12} md={7}>
                <Form.Item
                  name="uomId"
                  label="Primary UOM"
                  tooltip="The unit this item is purchased and stocked in"
                  rules={[{ required: true, message: 'UOM is required' }]}
                >
                  <Select
                    placeholder="Select Primary UOM"
                    disabled={keyLocked || !form.getFieldValue('itemTypeId')}
                    onChange={handleUomPairChange}
                    options={formUomOptions.map(opt => ({ value: String(opt.id ?? opt.value ?? ''), label: opt.symbol || opt.name || '' }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={7}>
                <Form.Item
                  name="secondaryUomId"
                  label="Secondary UOM"
                  tooltip="The lower unit this item is consumed in, used for BOM consumption"
                  // Required when creating only. An older fabric saved without one must still save,
                  // or its variants could never be added to or changed. Keyed on edit mode, not on
                  // keyLocked: an unused item opens unlocked, and the rule then blocked its save with
                  // an error on a field scrolled out of view.
                  rules={[
                    { required: isFabricCategory && !isEditMode, message: 'Secondary UOM is required for fabric items' },
                  ]}
                >
                    <Select
                      placeholder={isFabricCategory && !isEditMode ? 'Select Secondary UOM (required)' : 'Select Secondary UOM (optional)'}
                      allowClear={!isFabricCategory}
                      disabled={keyLocked || !form.getFieldValue('itemTypeId')}
                      onChange={handleUomPairChange}
                      options={formUomOptions.map(opt => ({ value: String(opt.id ?? opt.value ?? ''), label: opt.symbol || opt.name || '' }))}
                    />
                </Form.Item>
              </Col>
              {/* A conversion only exists when the secondary UOM differs from the primary
                  (e.g. buy in Gross, consume in Pieces). The server rejects the save without it. */}
              {needsUomConversion && (
                <Col xs={24} sm={12} md={6}>
                  <Form.Item
                    name="uomConversionFactor"
                    label={`1 ${uomSymbolById(watchedUomId) || 'Primary'} = ? ${uomSymbolById(watchedSecondaryUomId) || 'Secondary'}`}
                    tooltip="How many secondary UOM make up one primary UOM. BOM purchase quantities are converted with this factor."
                    rules={[
                      { required: true, message: 'Conversion factor is required' },
                      { type: 'number', min: 0.000001, message: 'Conversion factor must be greater than zero' },
                    ]}
                  >
                    <InputNumber
                      placeholder="e.g. 144"
                      disabled={keyLocked}
                      controls={false}
                      min={0.000001}
                      precision={6}
                      style={{ width: '100%', height: 40 }}
                    />
                  </Form.Item>
                </Col>
              )}
              <Col xs={24} sm={12} md={6}>
                <Form.Item
                  name="hsnCode"
                  label="HSN Code"
                  rules={[{ required: true, message: 'HSN Code is required' }]}
                >
                  <Input placeholder="Enter HSN Code" disabled={keyLocked} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={12}>
                <Form.Item
                  name="defaultAllowance"
                  label="Allowance"
                  rules={[
                    { required: true, message: 'Allowance is required' },
                    { type: 'number', min: 0, message: 'Allowance cannot be negative' },
                  ]}
                >
                  <InputNumber
                    placeholder="Enter Allowance"
                    disabled={keyLocked}
                    controls={false}
                    suffix="%"
                    min={0}
                    precision={2}
                    style={{ width: '100%', height: 40 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="description" label="Description">
              <Input.TextArea rows={2} maxLength={500} disabled={keyLocked} placeholder="Optional description / composition (auto-fills costing fabric description)" />
            </Form.Item>

            {/* Edit only. A new item is always active and always has at least one variant, so
                offering the choice at creation is a way to create something unusable. Note this
                field being unmounted DOES drop it from onFinish's values — preserve keeps a value
                in the store, but validateFields() builds its name-path list from MOUNTED entities
                only (@rc-component/form useForm.js:774-782, then :855) — which is why the payload
                below sets isActive explicitly rather than relying on handleAdd's setFieldsValue. */}
            {isEditMode && (
              <Form.Item name="isActive" label="Active" valuePropName="checked">
                <Checkbox>Is Active</Checkbox>
              </Form.Item>
            )}

            {/* Variants Section */}
            {hasVariantSection && (
              <div
                style={{
                  background: 'var(--card-bg)',
                  borderRadius: 8,
                  padding: 16,
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 16,
                  }}
                >
                  <Text strong style={{ fontSize: 16 }}>
                    <AppstoreOutlined style={{ marginRight: 8 }} />
                    Item Variants ({activeVariantsWithIndex.length})
                  </Text>
                  <Button type="dashed" icon={<PlusOutlined />} onClick={addVariant}>
                    Add Variant
                  </Button>
                </div>

                {/* Variant Tabs — each chip holds the editable variant name */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {activeVariantsWithIndex.map(({ originalIndex }, displayIndex) => (
                    <Tag
                      key={originalIndex}
                      color={activeVariantIndex === originalIndex ? 'blue' : 'default'}
                      style={{
                        cursor: 'pointer',
                        padding: '4px 12px',
                        fontSize: 14,
                        border:
                          duplicateVariantIndex === originalIndex
                              ? '2px solid var(--error-color)'
                              : activeVariantIndex === originalIndex
                              ? '2px solid var(--primary-color)'
                              : '1px solid var(--border-color)',
                      }}
                      onClick={() => {
                        setActiveVariantIndex(originalIndex);
                        setDuplicateVariantIndex(null);
                      }}
                      closable={activeVariantsWithIndex.length > 1}
                      onClose={(e) => {
                        e.preventDefault();
                        deleteVariant(originalIndex);
                      }}
                    >
                      {variants[originalIndex]?.variantName?.trim() || `Variant ${displayIndex + 1}`}
                    </Tag>
                  ))}
                </div>

                {/* Active Variant Fields */}
                {activeVariantsWithIndex.length > 0 && variants[activeVariantIndex]?.isActive !== false && (
                  <div
                    style={{
                      background: duplicateVariantIndex === activeVariantIndex ? 'var(--bg-elevated)' : 'var(--card-bg)',
                      borderRadius: 8,
                      padding: 16,
                      border:
                        duplicateVariantIndex === activeVariantIndex
                          ? '1px solid rgba(255,69,58,0.12)'
                          : '1px solid var(--border-color)',
                    }}
                  >
                    {duplicateVariantIndex === activeVariantIndex && (
                      <div
                        style={{
                          background: 'rgba(255,69,58,0.06)',
                          border: '1px solid rgba(255,69,58,0.18)',
                          borderRadius: 4,
                          padding: '8px 12px',
                          marginBottom: 16,
                          color: 'var(--error-color)',
                        }}
                      >
                        <ExclamationCircleOutlined style={{ marginRight: 8 }} />
                        {duplicateReason === 'name'
                          ? 'This variant name is already used by another variant. Please enter a unique name.'
                          : 'This variant has duplicate attribute values. Please update at least one attribute.'}
                      </div>
                    )}
                    {/* A used variant keeps its name and attributes; it can only be removed (inactivated). */}
                    <ConfigProvider componentDisabled={isVariantLocked(variants[activeVariantIndex])}>
                    {/* Variant identity. The name is what users see everywhere downstream
                        (costing, BOM, PO, GRN); the code is a server-generated SKU. */}
                    <Row gutter={16}>
                      <Col xs={24} md={12}>
                        <Form.Item
                          label={
                            <span>
                              Variant Name <span style={{ color: 'var(--error-color, #ff4d4f)' }}>*</span>
                            </span>
                          }
                          help="At least 5 characters, unique within this item"
                        >
                          <Input name="variantName"
                            value={variants[activeVariantIndex]?.variantName || ''}
                            placeholder="e.g. Single Jersey 180 GSM Navy"
                            maxLength={255}
                            onChange={(e) => updateVariantField(activeVariantIndex, 'variantName', e.target.value)}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={12}>
                        <Form.Item label="Variant Code">
                          {variants[activeVariantIndex]?.variantCode ? (
                            <Tag style={{ fontFamily: 'monospace', fontSize: 13, padding: '4px 10px' }}>
                              {variants[activeVariantIndex].variantCode}
                            </Tag>
                          ) : (
                            <Text type="secondary" style={{ fontSize: 13 }}>
                              Generated automatically on save
                            </Text>
                          )}
                        </Form.Item>
                      </Col>
                    </Row>
                    <Row gutter={16}>
                      {formAttributes.map((attr) => (
                        <Col xs={24} md={12} key={attr.id}>
                          <Form.Item
                            label={
                              <span>
                                {attr.attributeName} <span style={{ color: 'var(--error-color, #ff4d4f)' }}>*</span>
                              </span>
                            }
                          >
                            {renderAttributeField(attr, activeVariantIndex)}
                          </Form.Item>
                        </Col>
                      ))}
                    </Row>
                    </ConfigProvider>

                    {/* Variant Image Upload */}
                    <div style={{ marginTop: 4 }}>
                      <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                        Variant Image (Optional)
                      </Text>
                      <FileUpload
                        accept="image/png,image/jpeg,image/jpg"
                        maxSizeMB={10}
                        previewUrl={getVariantPreviewUrl(activeVariantIndex)}
                        fileName={getVariantFileName(activeVariantIndex)}
                        fileType={getVariantFileType(activeVariantIndex)}
                        fileSize={getVariantFileSize(activeVariantIndex)}
                        onSelect={(file) => handleVariantImageSelect(activeVariantIndex, file)}
                        onRemove={() => handleVariantImageRemove(activeVariantIndex)}
                        disabled={(isEditMode && !canUpdate) || variants[activeVariantIndex]?._imageUploading}
                        loading={
                          variants[activeVariantIndex]?._imageUploading ||
                          (variantImagesLoading && !getVariantPreviewUrl(activeVariantIndex))
                        }
                        compact
                        placeholder="Click or drag to upload variant image"
                        infoMessage={
                          variants[activeVariantIndex]?.id
                            ? 'Image changes are saved immediately and independently of the other variant fields.'
                            : 'The image will be uploaded automatically after you save the item.'
                        }
                      />
                    </div>
                  </div>
                )}

                {/* Variant Summary Table */}
                {activeVariantsWithIndex.length > 1 && (
                  <div style={{ marginTop: 16 }}>
                    <Text type="secondary" style={{ marginBottom: 8, display: 'block' }}>
                      Quick Summary - All Variants
                    </Text>
                    <Table
                      dataSource={activeVariantsWithIndex}
                      rowKey={(item) => item.originalIndex}
                      size="small"
                      pagination={false}
                      scroll={{ x: 'max-content' }}
                      columns={[
                        {
                          title: '#',
                          width: 50,
                          align: 'center',
                          render: (_, __, idx) => <Badge count={idx + 1} style={{ backgroundColor: 'var(--primary-color)' }} />,
                        },
                        {
                          title: 'Variant Name',
                          align: 'left',
                          render: (_, record, idx) =>
                            (record.variant?.variantName || '').trim() || `Variant ${idx + 1}`,
                        },
                        {
                          title: 'Variant Code',
                          align: 'left',
                          render: (_, record) =>
                            record.variant?.variantCode ? (
                              <Tag style={{ fontFamily: 'monospace', margin: 0 }}>{record.variant.variantCode}</Tag>
                            ) : (
                              <Text type="secondary" style={{ fontSize: 12 }}>—</Text>
                            ),
                        },
                        ...formAttributes.map((attr) => {
                          const attrNameLower = (attr.attributeName || '').toLowerCase();
                          const isColorAttr = attrNameLower.includes('color') || attrNameLower.includes('colour');
                          return {
                            title: attr.attributeName,
                            dataIndex: ['variant', attr.id],
                            align: 'center',
                            render: (val) => {
                              if (!val) return <Text type="secondary">—</Text>;
                              // Safety: if val is an object (e.g. {value, label}), convert to string
                              if (typeof val === 'object' && val !== null) {
                                const display = val.label || val.value || val.name || JSON.stringify(val);
                                return String(display);
                              }
                              if (isColorAttr && isPantoneCode(val)) {
                                return <PantoneColorSwatch value={val} size={20} showLabel />;
                              }
                              return String(val);
                            },
                          };
                        }),
                        {
                          title: 'Image',
                          width: 50,
                          align: 'center',
                          render: (_, record) => {
                            const v = variants[record.originalIndex];
                            const hasImage = v && !v._imageRemoved && (v._imagePreviewUrl || v._imageFile);
                            if (!hasImage) return <Text type="secondary">—</Text>;
                            return v._imagePreviewUrl ? (
                              <div style={{ width: 28, height: 28, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                                <img src={v._imagePreviewUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              </div>
                            ) : (
                              <FileImageOutlined style={{ color: 'var(--primary-color)' }} />
                            );
                          },
                        },
                        {
                          title: 'Actions',
                          width: 80,
                          align: 'center',
                          render: (_, record) => (
                            <Space>
                              <Button
                                type="text"
                                size="small"
                                icon={<EditOutlined />}
                                onClick={() => setActiveVariantIndex(record.originalIndex)}
                              />
                              {activeVariantsWithIndex.length > 1 && (
                                <Button
                                  type="text"
                                  size="small"
                                  danger
                                  icon={<DeleteOutlined />}
                                  onClick={() => deleteVariant(record.originalIndex)}
                                />
                              )}
                            </Space>
                          ),
                        },
                      ]}
                    />
                  </div>
                )}
              </div>
            )}

          </Form>
        )}
      </Modal>
      {/* View Drawer */}
      <Drawer
        title={
          <Space>
            <EyeOutlined />
            <span>Item Details</span>
          </Space>
        }
        placement="right"
        size="large"
        onClose={() => {
          // Clean up drawer image blob URLs
          Object.values(drawerVariantImages).forEach((url) => {
            if (url && url !== 'loading') URL.revokeObjectURL(url);
          });
          setDrawerVariantImages({});
          setViewDrawerVisible(false);
          setViewingItem(null);
        }}
        open={viewDrawerVisible}
        extra={
          <Space>
            {canUpdate && (
              <Button
                type="primary"
                icon={<EditOutlined />}
                onClick={() => {
                  setViewDrawerVisible(false);
                  handleEdit(viewingItem);
                }}
              >
                Edit
              </Button>
            )}
          </Space>
        }
      >
        {viewingItem && (
          <>
            <div style={{ marginBottom: 24 }}>
              <Text strong style={{ fontSize: 16 }}>{viewingItem.itemName}</Text>
              <Space style={{ marginLeft: 12 }}>
                <Tag color={viewingItem.isActive !== false ? 'success' : 'default'}>
                  {viewingItem.isActive !== false ? 'Active' : 'Inactive'}
                </Tag>
              </Space>
            </div>

            <Divider titlePlacement="start">Basic Information</Divider>
            <Descriptions column={1} size="small" styles={{ label: { width: 140 } }} items={[
              { key: 'id', label: 'Item ID', children: viewingItem.id },
              { key: 'code', label: 'Item Code', children: viewingItem.itemCode || '-' },
              { key: 'category', label: 'Category', children: viewingItem.categoryName || '-' },
              { key: 'subcategory', label: 'Subcategory', children: viewingItem.subCategoryName || '-' },
              { key: 'itemType', label: 'Item Type', children: viewingItem.itemTypeName || '-' },
              { key: 'uom', label: 'UOM', children: viewingItem.uomName || '-' },
              { key: 'secondaryUom', label: 'Secondary UOM', children: viewingItem.secondaryUomName || '-' },
              {
                key: 'conversion',
                label: 'UOM Conversion',
                children: viewingItem.uomConversionFactor != null
                  ? `1 ${viewingItem.uomSymbol || viewingItem.uomName} = ${Number(viewingItem.uomConversionFactor)} ${viewingItem.secondaryUomSymbol || viewingItem.secondaryUomName}`
                  : '-',
              },
              { key: 'hsn', label: 'HSN Code', children: viewingItem.hsnCode || '-' },
              { key: 'allowance', label: 'Allowance', children: viewingItem.defaultAllowance != null ? `${Number(viewingItem.defaultAllowance)}%` : '-' },
            ]} />

            <Divider titlePlacement="start">Variants</Divider>
            {Array.isArray(viewingItem.variants) && viewingItem.variants.length > 0 ? (
              <div style={{ maxHeight: '50vh', overflowY: 'auto', paddingRight: 8 }}>
                <div style={{ display: 'grid', gap: 12 }}>
                  {viewingItem.variants.map((v, idx) => (
                    <div
                      key={v.id || idx}
                      style={{
                        marginBottom: 0,
                        padding: 12,
                        border: '1px solid var(--border-color)',
                        borderRadius: 6,
                        background: 'var(--card-bg)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <Text strong>{v.variantName?.trim() || `Variant ${idx + 1}`}</Text>
                        {v.variantCode && (
                          <Tag style={{ fontFamily: 'monospace', margin: 0 }}>{v.variantCode}</Tag>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                        {v.attributes && Object.keys(v.attributes).length > 0 ? (
                          Object.entries(v.attributes).map(([k, val]) => {
                            const displayVal = val ?? '-';
                            const kLower = k.toLowerCase();
                            const isColorAttr = kLower.includes('color') || kLower.includes('colour');
                            const usePantone = isColorAttr && typeof displayVal === 'string' && isPantoneCode(displayVal);
                            const hex = !usePantone && typeof displayVal === 'string' ? getColorHex(displayVal) : null;
                            return (
                              <div
                                key={k}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: 8,
                                  padding: '6px 10px',
                                  background: 'var(--bg-tertiary)',
                                  borderRadius: 6,
                                  border: '1px solid var(--border-color)',
                                  minWidth: 120,
                                }}
                              >
                                <Text type="secondary" style={{ fontSize: 12, minWidth: 80 }}>{k}</Text>
                                {usePantone ? (
                                  <PantoneColorSwatch value={displayVal} size={18} showLabel />
                                ) : hex ? (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <div style={{ width: 18, height: 18, borderRadius: 4, background: hex, border: '1px solid rgba(0,0,0,0.12)' }} />
                                    <Text>{String(displayVal)}</Text>
                                  </div>
                                ) : (
                                  <Text>{String(displayVal)}</Text>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <Text type="secondary">-</Text>
                        )}
                      </div>

                      {/* Variant Image in Drawer */}
                      {v.id && drawerVariantImages[v.id] === 'loading' ? (
                        <div style={{ marginTop: 10 }}>
                          <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
                            Image
                          </Text>
                          <div
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 6,
                              border: '1px dashed var(--border-color)',
                              background: 'var(--bg-secondary, #f8fafc)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Spin size="small" />
                          </div>
                        </div>
                      ) : v.id && drawerVariantImages[v.id] ? (
                        <div style={{ marginTop: 10 }}>
                          <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4 }}>
                            Image
                          </Text>
                          <div
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 6,
                              overflow: 'hidden',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-secondary, #f8fafc)',
                              cursor: 'pointer',
                            }}
                            onClick={() => window.open(drawerVariantImages[v.id], '_blank', 'noopener')}
                          >
                            <img
                              src={drawerVariantImages[v.id]}
                              alt={`Variant ${idx + 1}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <Text type="secondary">No variants available</Text>
            )}
          </>
        )}
      </Drawer>
    </div>
  );
};

export default ItemMaster;
