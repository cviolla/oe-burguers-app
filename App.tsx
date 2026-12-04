
import React, { useState, useEffect, useRef } from 'react';
import { AppView, Product, CartItem, ScheduledTime, DeliveryFee } from './types';
import { INITIAL_PRODUCTS, PRODUCT_ADDONS } from './constants';

import { supabase } from './supabase';

interface DialogConfig {
  isOpen: boolean;
  title: string;
  message: string;
  type: 'alert' | 'confirm' | 'prompt';
  onConfirm: (value?: string) => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  icon?: string;
  placeholder?: string;
  defaultValue?: string;
}
import Home from './pages/Home';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Checkout, { CheckoutData } from './pages/Checkout';
import Onboarding from './pages/Onboarding';
import Navbar from './components/Navbar';

const Coupons = React.lazy(() => import('./pages/Coupons'));
const Profile = React.lazy(() => import('./pages/Profile'));
const OrderHistory = React.lazy(() => import('./pages/OrderHistory'));
const Addresses = React.lazy(() => import('./pages/Addresses'));
const Scheduling = React.lazy(() => import('./pages/Scheduling'));
const Notifications = React.lazy(() => import('./pages/Notifications'));
const PaymentMethods = React.lazy(() => import('./pages/PaymentMethods'));
const Settings = React.lazy(() => import('./pages/Settings'));
const Login = React.lazy(() => import('./pages/Login'));
const Legal = React.lazy(() => import('./pages/Legal'));
const StoreInfo = React.lazy(() => import('./pages/StoreInfo'));

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>('onboarding');
  const [printData, setPrintData] = useState<any>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('print') === 'order') {
      const savedData = localStorage.getItem('print_data');
      if (savedData) {
        setPrintData(JSON.parse(savedData));
        setTimeout(() => {
          window.print();
        }, 1000);
      }
    }
  }, []);
  const [session, setSession] = useState<any>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    const saved = localStorage.getItem('oe_cart');
    return saved ? JSON.parse(saved) : [];
  });
  const [products, setProducts] = useState<Product[]>([]);
  const [lastCompletedCart, setLastCompletedCart] = useState<CartItem[]>([]);
  const [scheduledTime, setScheduledTime] = useState<ScheduledTime | null>(null);
  const [userName, setUserName] = useState<string>(() => localStorage.getItem('oe_user_name') || '');
  const [userPhone, setUserPhone] = useState<string>(() => localStorage.getItem('oe_user_phone') || '');
  const [preferredPayment, setPreferredPayment] = useState<string>(() => localStorage.getItem('oe_preferred_payment') || '');
  const [savedAddress, setSavedAddress] = useState<any>(() => {
    const saved = localStorage.getItem('oe_saved_address');
    return saved ? JSON.parse(saved) : null;
  });
  const [legalDoc, setLegalDoc] = useState<'privacy-policy' | 'terms-of-use'>('privacy-policy');
  const [loading, setLoading] = useState(false);
  const [deliveryFees, setDeliveryFees] = useState<any[]>([]);
  const [productAddons, setProductAddons] = useState<any[]>([]);
  const [isAddonsVisible, setIsAddonsVisible] = useState(true);
  const [storeStatus, setStoreStatus] = useState<'auto' | 'open' | 'closed'>('auto');
  const [categories, setCategories] = useState<string[]>(['Burgers', 'Combos', 'Batata-frita', 'Promoções', 'Sobremesas', 'Bebidas', 'Porções', 'Combo na Caixa']);
  const [userOrders, setUserOrders] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [addresses, setAddresses] = useState<any[]>(() => {
    const saved = localStorage.getItem('oe_addresses');
    if (saved) return JSON.parse(saved);
    return [];
  });

  const [dialog, setDialog] = useState<DialogConfig>({
    isOpen: false,
    title: '',
    message: '',
    type: 'alert',
    onConfirm: () => { },
    onCancel: () => { },
  });

  const showAlert = (title: string, message: string, icon = 'info') => {
    return new Promise<void>((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'alert',
        icon,
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve();
        },
        onCancel: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve();
        },
        confirmText: 'ENTENDIDO'
      });
    });
  };

  const handleNavigate = (view: AppView) => {
    const restrictedViews = ['checkout', 'scheduling', 'cart'];
    if (!isOpen && restrictedViews.includes(view)) {
      showAlert("Loja Fechada", "A loja está fechada no momento. Por favor, volte durante nosso horário de funcionamento (18:00 às 00:30).", "lock_clock");
      return;
    }
    setCurrentView(view);
  };

  const showConfirm = (title: string, message: string, confirmText = 'Confirmar', cancelText = 'Cancelar', icon = 'help_outline') => {
    return new Promise<boolean>((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'confirm',
        icon,
        confirmText,
        cancelText,
        onConfirm: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(true);
        },
        onCancel: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(false);
        }
      });
    });
  };

  const showPrompt = (title: string, message: string, defaultValue = '', placeholder = '', icon = 'edit') => {
    return new Promise<string | null>((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'prompt',
        icon,
        defaultValue,
        placeholder,
        onConfirm: (value) => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(value || '');
        },
        onCancel: () => {
          setDialog(prev => ({ ...prev, isOpen: false }));
          resolve(null);
        }
      });
    });
  };

  useEffect(() => {
    localStorage.setItem('oe_addresses', JSON.stringify(addresses));
  }, [addresses]);

  useEffect(() => {
    localStorage.setItem('oe_user_name', userName);
  }, [userName]);

  useEffect(() => {
    localStorage.setItem('oe_user_phone', userPhone);
  }, [userPhone]);

  useEffect(() => {
    localStorage.setItem('oe_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('oe_preferred_payment', preferredPayment);
  }, [preferredPayment]);

  // Sincronizar savedAddress com o endereço padrão da lista de endereços
  useEffect(() => {
    const defaultAddr = addresses.find(a => a.isDefault);
    if (defaultAddr) {
      const currentSavedStr = JSON.stringify(savedAddress);
      const defaultAddrStr = JSON.stringify({
        street: defaultAddr.street,
        number: defaultAddr.number,
        neighborhood: defaultAddr.neighborhood,
        complement: defaultAddr.complement || ''
      });

      if (currentSavedStr !== defaultAddrStr) {
        setSavedAddress({
          street: defaultAddr.street,
          number: defaultAddr.number,
          neighborhood: defaultAddr.neighborhood,
          complement: defaultAddr.complement || ''
        });
      }
    } else if (addresses.length > 0) {
      // Se não tem padrão mas tem endereços, define o primeiro como padrão
      setAddresses(prev => prev.map((a, i) => i === 0 ? { ...a, isDefault: true } : a));
    }
  }, [addresses]);

  useEffect(() => {
    if (savedAddress) {
      localStorage.setItem('oe_saved_address', JSON.stringify(savedAddress));
    } else {
      localStorage.removeItem('oe_saved_address');
    }
  }, [savedAddress]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (userPhone.length === 14) {
      recoverUserData(userPhone);
      fetchUserOrders(userPhone);
    }
  }, [userPhone]);

  useEffect(() => {
    if (userName && userPhone.length === 14) {
      const timer = setTimeout(async () => {
        try {
          await supabase.from('customers').upsert({
            phone: userPhone,
            name: userName
          }, { onConflict: 'phone' });
        } catch (e) {
          console.warn("Silent background persist failed:", e);
        }
      }, 5000); // 5s debounce
      return () => clearTimeout(timer);
    }
  }, [userName, userPhone]);

  useEffect(() => {
    Promise.all([
      fetchProducts(),
      fetchDeliveryFees(),
      fetchAddons(),
      fetchStoreStatus(),
      fetchCategories()
    ]);

    window.history.replaceState({ view: currentView }, '');

    const handlePopState = (event: PopStateEvent) => {
      if (event.state && event.state.view) {
        setCurrentView(event.state.view);
      }
    };

    window.addEventListener('popstate', handlePopState);

    // Solicitar permissão de notificação no primeiro clique (necessário para iOS/Safari)
    const requestNotificationPermission = () => {
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
      window.removeEventListener('click', requestNotificationPermission);
    };
    window.addEventListener('click', requestNotificationPermission);

    const handleInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);

    // Initial fetch for orders if phone exists
    if (userPhone) {
      fetchUserOrders(userPhone);
    }

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('click', requestNotificationPermission);
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
    };
  }, []);

  // Ref para acompanhar o status atual dentro do callback do realtime (evita stale closure)
  const storeStatusRef = useRef(storeStatus);

  useEffect(() => {
    storeStatusRef.current = storeStatus;
  }, [storeStatus]);

  // Real-time listener for app data synchronization
  useEffect(() => {
    const channel = supabase
      .channel('app-realtime-sync')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_config', filter: 'key=eq.store_status' },
        (payload: any) => {
          const newStatus = (payload.new as any)?.value;
          // Se o status mudou em relação ao atual, recarrega a página para garantir atualização completa
          if (newStatus && newStatus !== storeStatusRef.current) {
            console.log('Status da loja alterado. Atualizando página...');
            window.location.reload();
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'items' },
        () => fetchProducts()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'item_variants' },
        () => fetchProducts()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'delivery_fees' },
        () => fetchDeliveryFees()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'options' },
        () => fetchAddons()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'categories' },
        () => {
          fetchCategories();
          fetchProducts();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders' },
        () => {
          if (userPhone) fetchUserOrders(userPhone);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userPhone]);

  useEffect(() => {
    const checkOpenStatus = () => {
      if (storeStatus === 'open') {
        setIsOpen(true);
        return;
      }
      if (storeStatus === 'closed') {
        setIsOpen(false);
        return;
      }

      const now = new Date();
      const hour = now.getHours();
      const minutes = now.getMinutes();
      const currentTimeNumber = hour * 100 + minutes;

      // Horário: 18:00 às 00:30 (transição de meia-noite)
      const isNight = currentTimeNumber >= 1800 && currentTimeNumber <= 2359;
      const isMorning = currentTimeNumber >= 0 && currentTimeNumber <= 30; // Até 00:30

      setIsOpen(isNight || isMorning);
    };

    checkOpenStatus();
    const statusTimer = setInterval(checkOpenStatus, 30000);
    const syncData = () => {
      if (document.hidden) return;
      fetchStoreStatus();
      fetchProducts();
      if (userPhone) fetchUserOrders(userPhone);
    };
    const syncTimer = setInterval(syncData, 120000);
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        checkOpenStatus();
        syncData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(statusTimer);
      clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [storeStatus, userPhone]);

  // Efeito para garantir que views restritas não sejam acessadas se a loja fechar subitamente
  useEffect(() => {
    const restrictedViews = ['checkout', 'scheduling', 'cart'];
    if (!isOpen && restrictedViews.includes(currentView)) {
      setCurrentView('home');
    }
  }, [isOpen, currentView]);

  useEffect(() => {
    // Só adiciona ao histórico se a view atual for diferente da última registrada
    if (window.history.state?.view !== currentView) {
      window.history.pushState({ view: currentView }, '');
    }
    // Garante que a página abra sempre no topo ao trocar de view
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [currentView]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Evitar gatilhos de teclado se estiver digitando em um input ou textarea
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'TEXTAREA') {
        if (e.key === 'Enter') {
          // Se for Enter no input, permite o comportamento padrão de submit/fechamento
          return;
        }
        if (e.key !== 'Escape') return; // Esc sempre volta, mesmo em inputs
      }

      switch (e.key) {
        case 'ArrowLeft':
        case 'Escape':
          handleGlobalBack();
          break;
        case 'ArrowRight':
        case 'Enter':
          handleGlobalForward();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, cart, selectedProduct]); // Dependências para garantir que os handlers tenham o estado atual

  const handleGlobalBack = () => {
    switch (currentView) {
      case 'product_detail':
      case 'cart':
      case 'coupons':
      case 'profile':
      case 'editor':
        setCurrentView('home');
        break;
      case 'checkout':
        setCurrentView('cart');
        break;
      case 'scheduling':
        setCurrentView('checkout');
        break;
      case 'settings':
        setCurrentView('profile');
        break;
      case 'addresses':
      case 'payment_methods':
        setCurrentView('profile');
        break;
      case 'legal':
        setCurrentView('settings');
        break;
      case 'order_history':
        setCurrentView('profile');
        break;
      case 'login':
        setCurrentView('onboarding');
        break;
    }
  };

  const recoverUserData = async (phone: string) => {
    try {
      // 1. Try to recover from customers table first (Profile)
      const { data: customerData } = await supabase
        .from('customers')
        .select('*')
        .eq('phone', phone)
        .single();

      if (customerData) {
        if (customerData.name && !userName) {
          setUserName(customerData.name);
          localStorage.setItem('oe_user_name', customerData.name);
        }
      }

      // 2. Recover last order details (Address and Payment)
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('client_phone', phone)
        .order('created_at', { ascending: false })
        .limit(1);

      if (data && data.length > 0) {
        const lastOrder = data[0];

        // Recover name if still missing
        if (lastOrder.client_name && !userName) {
          setUserName(lastOrder.client_name);
          localStorage.setItem('oe_user_name', lastOrder.client_name);
        }

        // Recover payment method
        if (lastOrder.payment_method) {
          const method = lastOrder.payment_method.toLowerCase();
          if (method !== 'ppt') { // Prevenir recuperação de método obsoleto
            setPreferredPayment(method);
            localStorage.setItem('oe_preferred_payment', method);
          }
        }

        // Recover address
        if (lastOrder.neighborhood) {
          const addrParts = (lastOrder.delivery_address || '').split(',');
          const street = addrParts[0]?.trim() || '';
          const numComp = addrParts[1]?.split('-') || [];
          const number = numComp[0]?.trim() || '';
          const complement = numComp[1]?.trim() || '';

          const recoveredAddr = {
            street,
            number,
            neighborhood: lastOrder.neighborhood,
            complement
          };

          setSavedAddress(recoveredAddr);
          localStorage.setItem('oe_saved_address', JSON.stringify(recoveredAddr));
        }
      }
    } catch (err) {
      console.error("Erro ao recuperar dados do usuário:", err);
    }
  };

  const handleGlobalForward = () => {
    switch (currentView) {
      case 'onboarding':
        handleNavigate('home');
        break;
      case 'cart':
        if (cart.length > 0) handleNavigate('checkout');
        break;
      case 'home':
        if (cart.length > 0) handleNavigate('cart');
        break;
      // Adicionar outras navegações automáticas conforme necessário
    }
  };

  const fetchStoreStatus = async () => {
    try {
      const { data, error } = await supabase
        .from('store_config')
        .select('value')
        .eq('key', 'store_status')
        .single();

      if (data && data.value) {
        setStoreStatus(data.value as any);
      }
    } catch (err) {
      console.error("Erro ao buscar status da loja:", err);
    }
  };

  const fetchCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('name')
        .order('sort_order', { ascending: true });

      if (error) throw error;
      if (data && data.length > 0) {
        const catNames = data.map(c => c.name);
        setCategories(catNames);
      }
    } catch (err) {
      console.error("Erro ao buscar categorias:", err);
    }
  };

  const fetchUserOrders = async (phone: string) => {
    try {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .eq('client_phone', phone)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (data) setUserOrders(data);
    } catch (err) {
      console.error("Erro ao buscar pedidos do usuário:", err);
    }
  };

  const handleRepeatOrder = async (order: any) => {
    if (!order.order_items || order.order_items.length === 0) {
      showAlert("Erro", "Este pedido não contém itens para repetir.", "error_outline");
      return;
    }

    let addedAny = false;
    for (const item of order.order_items) {
      const product = products.find(p => p.name === item.product_name);
      if (product) {
        // Here we add with quantity 1 by default or the original quantity?
        // Let's use the original quantity to be helpful
        addToCart(product, item.quantity, []);
        addedAny = true;
      }
    }

    if (addedAny) {
      setCurrentView('cart');
      showAlert("Carrinho Atualizado", "Os itens do pedido anterior foram adicionados ao seu carrinho.", "shopping_cart");
    } else {
      showAlert("Produto Indisponível", "Os produtos deste pedido não estão mais disponíveis no cardápio.", "info");
    }
  };

  const fetchAddons = async () => {
    try {
      const { data: groupData } = await supabase
        .from('option_groups')
        .select('is_active')
        .eq('slug', 'adicionais')
        .single();

      if (groupData) setIsAddonsVisible(groupData.is_active);

      const { data, error } = await supabase
        .from('options')
        .select('*')
        .order('sort_order', { ascending: true });

      if (error) throw error;
      if (data) setProductAddons(data);
    } catch (err) {
      console.error("Erro ao buscar adicionais:", err);
    }
  };

  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase
        .from('products')
        .select('*');

      if (error) throw error;

      if (data) {
        const formattedProducts: Product[] = data.map(p => ({
          id: p.id,
          name: p.name,
          description: p.description || '',
          price: parseFloat(p.price),
          image: p.image,
          category: p.category_name || 'Geral',
          category_id: p.category_id,
          isBestSeller: false,
          isPopular: false,
          isActive: p.is_active
        }));
        setProducts(formattedProducts);
      }
    } catch (err) {
      console.error('Erro ao carregar produtos:', err);
      // Fallback para os dados iniciais se falhar
      setProducts(INITIAL_PRODUCTS);
    }
  };

  const fetchDeliveryFees = async () => {
    try {
      const { data, error } = await supabase
        .from('delivery_fees')
        .select('*')
        .order('neighborhood', { ascending: true });

      if (error) throw error;
      if (data) setDeliveryFees(data);
    } catch (err) {
      console.error('Erro ao carregar taxas de entrega:', err);
      // Fallback ou inicialização se estiver vazio
    }
  };

  const addToCart = (product: Product, quantity: number = 1, options: string[] = []) => {
    if (!isOpen) {
      showAlert("Loja Fechada", "A loja está fechada no momento. Por favor, volte durante nosso horário de funcionamento (18:00 às 00:30).", "lock_clock");
      return;
    }
    setCart(prev => {
      // Find if an identical item (same ID and options) exists
      const existingIndex = prev.findIndex(item =>
        item.id === product.id &&
        JSON.stringify(item.options || []) === JSON.stringify(options)
      );

      if (existingIndex > -1) {
        const newCart = [...prev];
        const item = newCart[existingIndex];
        newCart[existingIndex] = { ...item, quantity: item.quantity + quantity };
        return newCart;
      }

      // Calculate total price with add-ons using DB data primarily
      const addonsTotal = options.reduce((acc, opt) => {
        // Try to find in DB addons first, then fallback to constants
        const addon = productAddons.find(a => a.name === opt) || PRODUCT_ADDONS.find(a => a.label === opt);
        const price = addon ? (addon.price !== undefined ? addon.price : (addon.price_delta_cents ? addon.price_delta_cents / 100 : 0)) : 0;
        return acc + price;
      }, 0);

      const cartId = `${product.id}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      return [...prev, { ...product, price: product.price + addonsTotal, quantity, options, cartId }];
    });
    setCurrentView('home');
  };

  const removeFromCart = (cartId: string) => {
    setCart(prev => prev.filter(item => item.cartId !== cartId));
  };

  const updateQuantity = (cartId: string, delta: number) => {
    if (!isOpen && delta > 0) {
      alert("A loja está fechada. Você pode apenas remover itens ou reduzir quantidades.");
      return;
    }
    setCart(prev => prev.map(item => {
      if (item.cartId === cartId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const clearCart = async () => {
    const confirmed = await showConfirm(
      'Limpar Carrinho',
      'Deseja realmente remover todos os itens do seu carrinho?',
      'Limpar Tudo',
      'Manter Itens',
      'delete_sweep'
    );

    if (confirmed) {
      setCart([]);
      localStorage.removeItem('oe_cart');
    }
  };

  const navigateToProduct = (product: Product) => {
    setSelectedProduct(product);
    setCurrentView('product_detail');
  };

  const handleConfirmOrder = async (orderData: CheckoutData) => {
    setLoading(true);
    const subtotalCents = cart.reduce((acc, item) => acc + (item.price * item.quantity * 100), 0);

    // Pegar taxa do bairro selecionado
    const neighborhoodFee = deliveryFees.find(f =>
      f.neighborhood.toLowerCase() === (orderData.neighborhood || '').toLowerCase()
    );

    const deliveryFeeCents = scheduledTime ? 0 : (neighborhoodFee ? neighborhoodFee.fee_cents : (subtotalCents > 5000 ? 0 : 700));
    const totalCents = subtotalCents + deliveryFeeCents;

    try {
      const { data: dbOrder, error: orderError } = await supabase
        .from('orders')
        .insert({
          client_name: orderData.name || userName || 'Cliente OE BURGUERS',
          client_phone: orderData.phone,
          total_cents: totalCents,
          status: 'pendente',
          payment_method: orderData.paymentMethod,
          delivery_address: `${orderData.street}, ${orderData.number}${orderData.complement ? ' - ' + orderData.complement : ''}`,
          neighborhood: orderData.neighborhood,
          observation: orderData.observation,
          is_pickup: !!scheduledTime
        })
        .select()
        .single();

      if (orderError) {
        console.error("Erro Supabase ao criar pedido:", orderError);
        throw new Error(`Erro no banco: ${orderError.message}`);
      }

      if (!dbOrder) {
        throw new Error("O pedido foi criado, mas não conseguimos recuperar os detalhes. Por favor, fale conosco no WhatsApp.");
      }

      const orderDataTyped = dbOrder as any;

      const orderItems = cart.map(item => ({
        order_id: orderDataTyped.id,
        product_name: item.name,
        quantity: item.quantity,
        price_cents: Math.round(item.price * 100),
        options: item.options && item.options.length > 0 ? item.options : null
      }));

      const { error: itemsError } = await supabase
        .from('order_items')
        .insert(orderItems);

      if (itemsError) throw itemsError;

      // Tenta salvar o cliente silenciosamente (pode falhar por RLS, mas não deve travar o pedido)
      try {
        await supabase.from('customers').upsert({
          phone: orderData.phone,
          name: orderData.name || userName
        }, { onConflict: 'phone' });
      } catch (e) {
        console.warn("Erro ao salvar perfil do cliente (não crítico):", e);
      }

      // Save as preferences for next time
      localStorage.setItem('oe_preferred_payment', orderData.paymentMethod);
      localStorage.setItem('oe_saved_address', JSON.stringify({
        street: orderData.street,
        number: orderData.number,
        neighborhood: orderData.neighborhood,
        complement: orderData.complement
      }));
      setPreferredPayment(orderData.paymentMethod);
      setSavedAddress({
        street: orderData.street,
        number: orderData.number,
        neighborhood: orderData.neighborhood,
        complement: orderData.complement
      });

      // WhatsApp Message Generation
      const storeWhatsApp = "5521972724360";
      const now = new Date();
      const dateStr = now.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
      const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const itemsList = cart.map(item => {
        const optionsStr = item.options && item.options.length > 0 ? `\n   *Adicionais: ${item.options.join(', ')}*` : '';
        const totalPrice = (item.price * item.quantity).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return `*X${item.quantity} ${item.name}* ${optionsStr}\n   R$ ${totalPrice}`;
      }).join('\n\n');
      const orderId = orderDataTyped.short_id || orderDataTyped.id.slice(0, 5).toUpperCase();

      const message = `*NOVO PEDIDO: OE BURGUERS*
*#${orderId}*
------------------------------
*Data:* ${dateStr}
*Hora:* ${timeStr}

*Tipo:* ${scheduledTime ? 'Retirada' : 'Delivery'}

*Cliente:* ${orderData.name || userName}
*Tel:* ${orderData.phone}
*Endereço:* ${orderData.street} nº${orderData.number}${orderData.complement ? ' - ' + orderData.complement : ''}
*Bairro:* ${orderData.neighborhood}

------------------------------
*PRODUTOS*
${itemsList}

------------------------------
*RESUMO*
Subtotal: R$ ${(subtotalCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
Delivery: ${deliveryFeeCents === 0 ? 'Grátis' : `R$ ${(deliveryFeeCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
*Total: R$ ${(totalCents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*

------------------------------
*PAGAMENTO*
Forma: ${orderData.paymentMethod.toUpperCase()}
Status: Não pago
${orderData.paymentMethod.toUpperCase() === 'PIX' ? '\n*Chave PIX (CNPJ):*\n49336625000118\nOE BURGUERS\n\n*Por favor, envie o comprovante!*' : ''}

------------------------------
*OE BURGUERS agradece a preferência!*`;

      const encodedMessage = encodeURIComponent(message);
      const whatsappUrl = `https://wa.me/${storeWhatsApp}?text=${encodedMessage}`;

      // Redirecionar para o WhatsApp
      window.location.href = whatsappUrl;

      setLastCompletedCart([...cart]);
      setCart([]);
      setCurrentView('home');
    } catch (error: any) {
      console.error("Erro ao criar pedido:", error);
      showAlert("Erro no Pedido", "Houve um erro ao processar seu pedido: " + (error.message || "Tente novamente."), "error_outline");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    const confirmed = await showConfirm(
      'Encerrar sessão?',
      'Para sua segurança, ao sair, suas preferências e o carrinho atual serão removidos deste dispositivo.',
      'Sair da conta',
      'Manter conectado',
      'logout'
    );

    if (confirmed) {
      localStorage.removeItem('oe_user_name');
      localStorage.removeItem('oe_user_phone');
      localStorage.removeItem('oe_cart');
      localStorage.removeItem('oe_saved_address');
      localStorage.removeItem('oe_preferred_payment');
      setUserName('');
      setUserPhone('');
      setCart([]);
      setSavedAddress(null);
      setPreferredPayment('pix');
      setCurrentView('onboarding');
    }
  };

  const renderView = () => {
    if (printData) return <PrintView order={printData} />;
    switch (currentView) {
      case 'onboarding':
        return <Onboarding onStart={() => {
          if (!isOpen) {
            setCurrentView('store_info');
          } else {
            setCurrentView('home');
          }
        }} onLogin={() => setCurrentView('login')} onViewLegal={(slug) => {
          setLegalDoc(slug);
          setCurrentView('legal');
        }} />;
      case 'login':
        return <Login onBack={() => handleNavigate('onboarding')} onLogin={() => handleNavigate('home')} onResetPassword={() => { }} />;
      case 'home':
        return (
          <Home
            userName={userName}
            products={products}
            categoriesFromDB={categories}
            onProductClick={navigateToProduct}
            onLogout={handleLogout}
            cart={cart}
            onAddToCart={addToCart}
            onUpdateQty={(id, delta) => {
              const item = cart.find(i => i.id === id && (!i.options || i.options.length === 0));
              if (item && item.cartId) {
                updateQuantity(item.cartId, delta);
              } else if (delta > 0) {
                const product = products.find(p => p.id === id);
                if (product) addToCart(product, 1);
              }
            }}
            storeStatus={storeStatus}
            isOpen={isOpen}
            onOpenInfo={() => setCurrentView('store_info')}
            showAlert={showAlert}
            showConfirm={showConfirm}
            showPrompt={showPrompt}
          />
        );
      case 'product_detail':
        return selectedProduct ? (
          <ProductDetail
            product={selectedProduct}
            onBack={() => setCurrentView('home')}
            onAddToCart={(qty, opts) => addToCart(selectedProduct, qty, opts)}
            addons={productAddons}
            isAddonsVisible={isAddonsVisible}
            isOpen={isOpen}
            showAlert={showAlert}
          />
        ) : null;
      case 'cart':
        return <Cart cartItems={cart} onUpdateQty={updateQuantity} onRemove={removeFromCart} onClear={clearCart} onCheckout={() => isOpen ? handleNavigate('checkout') : showAlert("Loja Fechada", "A loja está fechada no momento. Por favor, volte durante nosso horário de funcionamento (18:00 às 00:30).", "lock_clock")} onBack={() => handleNavigate('home')} isOpen={isOpen} />;
      case 'store_info':
        return (
          <StoreInfo
            isOpen={isOpen}
            onBack={() => {
              if (!userName) { // Se não tem nome definido
                setCurrentView('onboarding');
              } else {
                setCurrentView('home');
              }
            }}
            onContinue={() => {
              setCurrentView('home');
            }}
            showAlert={showAlert}
          />
        );
      case 'checkout':
        return (
          <Checkout
            cartItems={cart}
            onBack={() => setCurrentView('cart')}
            onConfirm={handleConfirmOrder}
            scheduledTime={scheduledTime}
            onSelectSchedule={() => setCurrentView('scheduling')}
            onClearSchedule={() => setScheduledTime(null)}
            initialName={userName}
            initialPhone={userPhone}
            initialPayment={preferredPayment}
            initialAddress={savedAddress}
            deliveryFees={deliveryFees}
            isLoading={loading}
            onUpdateName={setUserName}
            onUpdatePhone={setUserPhone}
            onUpdateAddress={setSavedAddress}
            onUpdatePayment={setPreferredPayment}
            showAlert={showAlert}
          />
        );
      case 'scheduling':
        return (
          <Scheduling
            onBack={() => setCurrentView('checkout')}
            onConfirm={(time) => {
              setScheduledTime(time);
              setCurrentView('checkout');
            }}
          />
        );

      case 'coupons':
        return <Coupons onBack={() => setCurrentView('home')} />;
      case 'profile':
        return (
          <Profile
            userName={userName}
            userPhone={userPhone}
            preferredPayment={preferredPayment}
            savedAddress={savedAddress}
            userOrders={userOrders}
            onBack={() => setCurrentView('home')}
            onSettings={() => setCurrentView('settings')}
            onHistory={() => setCurrentView('order_history')}
            onAddresses={() => setCurrentView('addresses')}
            onNavigate={setCurrentView}
            isAdmin={false}
            deferredPrompt={deferredPrompt}
            onPromptUsed={() => setDeferredPrompt(null)}
            onUpdateName={setUserName}
            onUpdatePhone={setUserPhone}
            showPrompt={showPrompt}
            showAlert={showAlert}
            showConfirm={showConfirm}
            onRepeatOrder={handleRepeatOrder}
          />
        );
      case 'order_history':
        return <OrderHistory onBack={() => setCurrentView('profile')} userOrders={userOrders} onRepeatOrder={handleRepeatOrder} />;
      case 'addresses':
        return <Addresses onBack={() => setCurrentView('profile')} addresses={addresses} setAddresses={setAddresses} deliveryFees={deliveryFees} showAlert={showAlert} showConfirm={showConfirm} />;

      case 'settings':
        return (
          <Settings
            onBack={() => setCurrentView('profile')}
            onNavigate={setCurrentView}
            onViewLegal={(slug) => {
              setLegalDoc(slug);
              setCurrentView('legal');
            }}
            onDeleteAccount={() => {
              localStorage.removeItem('oe_user_name');
              localStorage.removeItem('oe_user_phone');
              localStorage.removeItem('oe_preferred_payment');
              localStorage.removeItem('oe_saved_address');
              localStorage.removeItem('oe_cart');
              localStorage.removeItem('oe_addresses');
              setUserName('');
              setUserPhone('');
              setPreferredPayment('pix');
              setSavedAddress(null);
              setCart([]);
              setAddresses([]);
              setCurrentView('onboarding');
            }}
            showAlert={showAlert}
            showConfirm={showConfirm}
          />
        );
      case 'notifications':
        return <Notifications onBack={() => setCurrentView('home')} />;
      case 'payment_methods':
        return (
          <PaymentMethods
            onBack={() => setCurrentView('profile')}
            preferredPayment={preferredPayment}
            onUpdatePayment={setPreferredPayment}
          />
        );
      case 'legal':
        return <Legal slug={legalDoc} onBack={() => setCurrentView('settings')} />;


      default:
        return (
          <Home
            products={products}
            userName={userName}
            onProductClick={navigateToProduct}
            onLogout={handleLogout}
            cart={cart}
            onAddToCart={(product, qty) => addToCart(product, qty)}
            onUpdateQty={(id, delta) => {
              const item = cart.find(i => i.id === id && (!i.options || i.options.length === 0));
              if (item && item.cartId) {
                updateQuantity(item.cartId, delta);
              } else if (delta > 0) {
                const product = products.find(p => p.id === id);
                if (product) addToCart(product, 1);
              }
            }}
            storeStatus={storeStatus}
            isOpen={isOpen}
            onOpenInfo={() => setCurrentView('store_info')}
          />
        );

    }
  };

  const showNavbar = !['onboarding', 'login', 'product_detail', 'cart', 'checkout', 'settings', 'order_history', 'addresses', 'scheduling', 'payment_methods', 'store_info', 'legal'].includes(currentView);

  return (
    <div className={`flex flex-col min-h-screen max-w-md md:max-w-4xl mx-auto relative shadow-2xl bg-dark-bg transition-all duration-500`}>
      <main className="flex-1 overflow-visible">
        <React.Suspense fallback={<div className="min-h-screen bg-dark-bg" />}>
          {renderView()}
        </React.Suspense>
      </main>
      {showNavbar && (
        <Navbar
          currentView={currentView}
          onNavigate={handleNavigate}
          cartCount={cart.reduce((acc, item) => acc + item.quantity, 0)}
          onLogout={handleLogout}
        />
      )}
      {cart.length > 0 && currentView !== 'checkout' && (
        <WhatsAppMovable isVisible={true} />
      )}

      <CustomDialog config={dialog} />
    </div>
  );
};

const CustomDialog: React.FC<{ config: DialogConfig }> = ({ config }) => {
  const [inputValue, setInputValue] = useState(config.defaultValue || '');

  useEffect(() => {
    if (config.isOpen) {
      setInputValue(config.defaultValue || '');
    }
  }, [config.isOpen, config.defaultValue]);

  if (!config.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6 animate-in fade-in duration-300">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md"
        onClick={config.type === 'alert' ? () => config.onConfirm() : config.onCancel}
      />
      <div className="bg-dark-card w-full max-w-xs rounded-[2rem] border border-white/10 shadow-2xl relative z-[201] overflow-hidden animate-in zoom-in-95 duration-300 ring-1 ring-white/5">
        <div className="p-8 flex flex-col items-center text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary shadow-inner shadow-primary/5">
            <span className="material-icons-round text-3xl">{config.icon || (config.type === 'alert' ? 'info' : 'help_outline')}</span>
          </div>

          <div className="space-y-2 w-full">
            <h3 className="text-xl font-bold text-white tracking-tight leading-tight">{config.title}</h3>
            <p className="text-xs text-dark-text-secondary leading-relaxed font-medium px-2">
              {config.message}
            </p>
          </div>

          {config.type === 'prompt' && (
            <div className="w-full mt-2">
              <input
                autoFocus
                type="text"
                value={inputValue}
                onChange={(e) => {
                  let val = e.target.value;
                  const isPhoneInput = config.placeholder === '(00)00000-0000' || config.title?.toLowerCase().includes('whatsapp');
                  if (isPhoneInput) {
                    val = val
                      .replace(/\D/g, '')
                      .replace(/(\d{2})(\d)/, '($1)$2')
                      .replace(/(\d{5})(\d)/, '$1-$2')
                      .substring(0, 14);
                  }
                  setInputValue(val);
                }}
                placeholder={config.placeholder}
                className="w-full bg-dark-bg border border-white/10 rounded-xl py-3 px-4 text-sm text-white focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                onKeyDown={(e) => {
                  const isPhoneInput = config.placeholder === '(00)00000-0000' || config.title?.toLowerCase().includes('whatsapp');
                  const isInvalid = isPhoneInput && inputValue.length > 0 && inputValue.length !== 14;
                  if (e.key === 'Enter' && !isInvalid) config.onConfirm(inputValue);
                  if (e.key === 'Escape') config.onCancel();
                }}
              />
            </div>
          )}
        </div>

        <div className="flex border-t border-white/5">
          {config.type !== 'alert' && (
            <button
              onClick={config.onCancel}
              className="flex-1 py-5 text-[10px] font-black uppercase tracking-widest text-dark-text-secondary hover:bg-white/5 transition-colors border-r border-white/5 active:bg-white/10"
            >
              {config.cancelText || 'Cancelar'}
            </button>
          )}
          <button
            onClick={() => {
              const isPhoneInput = config.placeholder === '(00)00000-0000' || config.title?.toLowerCase().includes('whatsapp');
              const isInvalid = isPhoneInput && inputValue.length > 0 && inputValue.length !== 14;
              if (!isInvalid) config.onConfirm(inputValue);
            }}
            disabled={
              (config.placeholder === '(00)00000-0000' || config.title?.toLowerCase().includes('whatsapp')) &&
              inputValue.length > 0 &&
              inputValue.length !== 14
            }
            className={`flex-1 py-5 text-[10px] font-black uppercase tracking-widest transition-colors active:bg-primary/20 text-primary hover:bg-white/5 disabled:opacity-30 disabled:grayscale disabled:cursor-not-allowed`}
          >
            {config.confirmText || (config.type === 'confirm' ? 'Confirmar' : config.type === 'prompt' ? 'Salvar' : 'Entendido')}
          </button>
        </div>
      </div>
    </div>
  );
};

const WhatsAppMovable: React.FC<{ isVisible: boolean }> = ({ isVisible }) => {
  const [position, setPosition] = useState({ x: window.innerWidth - 80, y: 240 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<HTMLAnchorElement>(null);
  const offset = useRef({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent) => {
    if (dragRef.current) {
      dragRef.current.setPointerCapture(e.pointerId);
      const rect = dragRef.current.getBoundingClientRect();
      offset.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isDragging) {
      // Garantir que fique dentro da tela
      const newX = Math.min(Math.max(20, e.clientX - offset.current.x), window.innerWidth - 80);
      const newY = Math.min(Math.max(20, e.clientY - offset.current.y), window.innerHeight - 80);
      setPosition({ x: newX, y: newY });
    }
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  if (!isVisible) return null;

  return (
    <a
      ref={dragRef}
      href={`https://wa.me/5521972724360?text=${encodeURIComponent("Olá, vim do app OE Burguer's")}`}
      target="_blank"
      rel="noopener noreferrer"
      className="whatsapp-float group glass"
      style={{
        left: position.x,
        top: position.y,
        position: 'fixed',
        touchAction: 'none',
        cursor: isDragging ? 'grabbing' : 'grab'
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (isDragging) e.preventDefault(); // Evita abrir link se estiver apenas arrastando
      }}
    >
      <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
      </svg>
    </a>
  );
};

export default App;

const PrintView: React.FC<{ order: any }> = ({ order }) => {
  useEffect(() => {
    document.body.style.backgroundColor = 'white';
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, []);

  if (!order) return <div style={{ color: 'black', padding: '20px' }}>Erro: Dados do pedido não encontrados.</div>;

  const date = new Date(order.created_at).toLocaleString('pt-BR');
  const formatCurrency = (value: number) => (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const escapeHtml = (unsafe: string) => (unsafe || '').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  return (
    <div style={{ background: 'white', color: 'black', minHeight: '100vh', width: '100%' }}>
      <div id="print-receipt" style={{ display: 'block', margin: '0 auto' }}>
      <div className="print-center">
        <div className="print-bold print-lg">OE BURGUERS</div>
        <div className="print-bold print-lg" style={{ marginTop: '4px' }}>PEDIDO #{escapeHtml(order.short_id)}</div>
        <div style={{ fontSize: '8pt' }}>{escapeHtml(date)}</div>
      </div>

      <div className="print-dashed"></div>

      <div style={{ marginBottom: '8px' }}>
        <div className="print-bold">CLIENTE: {escapeHtml(order.client_name)}</div>
        <div>TEL: {escapeHtml(order.client_phone)}</div>
      </div>

      <div className="print-dashed"></div>

      <div style={{ marginBottom: '8px' }}>
        <div className="print-bold" style={{ textTransform: 'uppercase', fontSize: '8pt', marginBottom: '4px' }}>ITENS:</div>
        {order.order_items?.map((item: any, i: number) => (
          <div key={i} className="print-row print-bold">
            <span className="print-col-left">{item.quantity}x {escapeHtml(item.product_name)}</span>
            <span className="print-col-right">{formatCurrency(item.price_cents * item.quantity)}</span>
          </div>
        ))}
      </div>

      <div className="print-dashed"></div>

      <div className="print-row print-bold" style={{ fontSize: '11pt', margin: '6px 0' }}>
        <span className="print-col-left">TOTAL:</span>
        <span className="print-col-right">{formatCurrency(order.total_cents)}</span>
      </div>

      <div className="print-dashed"></div>

      <div style={{ marginBottom: '8px' }}>
        <div className="print-bold" style={{ fontSize: '9pt' }}>ENTREGA / RETIRADA:</div>
        <div className="print-bold">{order.is_pickup ? '📦 RETIRADA NO LOCAL' : '🛵 ENTREGA EM DOMICÍLIO'}</div>
        {!order.is_pickup && (
          <div style={{ marginTop: '4px', borderTop: '1px solid #eee', paddingTop: '2px' }}>
            {escapeHtml(order.delivery_address)}<br />
            <strong>Bairro:</strong> {escapeHtml(order.neighborhood)}
          </div>
        )}
      </div>

      <div className="print-dashed"></div>

      <div style={{ marginBottom: '8px' }}>
        <div className="print-bold" style={{ fontSize: '9pt' }}>PAGAMENTO:</div>
        <div>{escapeHtml(order.payment_method?.toUpperCase())}</div>
        <div className="print-bold">STATUS: {escapeHtml(order.payment_status?.toUpperCase() || 'PAGO')}</div>
      </div>

      {order.observation && (
        <div style={{ border: '1px solid black', padding: '4px', marginTop: '8px', fontStyle: 'italic', fontSize: '9pt' }}>
          <div className="print-bold">OBSERVAÇÕES:</div>
          {escapeHtml(order.observation)}
        </div>
      )}

      <div className="print-dashed"></div>

      <div className="print-center" style={{ marginTop: '10px', fontSize: '8pt' }}>
        OBRIGADO PELA PREFERÊNCIA!<br />
        {escapeHtml(date)}
        <br /><br />
        . . . . . . . . . . . . . . .
        <br /><br /><br />
      </div>
      </div>
    </div>
  );
};

