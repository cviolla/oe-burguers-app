
import React, { useState, useEffect } from 'react';
import { supabase } from './supabase';
import { Product, AdminSession } from './types';
import Editor from './pages/Editor';
import Login from './pages/Login';
import { INITIAL_PRODUCTS, PRODUCT_ADDONS } from './constants';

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

function App() {
  const [session, setSession] = useState<any>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [deliveryFees, setDeliveryFees] = useState<any[]>([]);
  const [productAddons, setProductAddons] = useState<any[]>([]);
  const [storeStatus, setStoreStatus] = useState<'auto' | 'open' | 'closed'>('auto');
  const [activeSession, setActiveSession] = useState<AdminSession | null>(null);
  const [loading, setLoading] = useState(false);

  // Dialog State
  const [dialog, setDialog] = useState<DialogConfig>({
    isOpen: false,
    title: '',
    message: '',
    type: 'alert',
    onConfirm: () => { },
    onCancel: () => { },
  });

  // Auth Effect
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Data Fetching
  const fetchProducts = async () => {
    try {
      const { data, error } = await supabase.from('products').select('*');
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
      setProducts(INITIAL_PRODUCTS); // Fallback
    }
  };

  const fetchDeliveryFees = async () => {
    try {
      const { data } = await supabase.from('delivery_fees').select('*').order('neighborhood', { ascending: true });
      if (data) setDeliveryFees(data);
    } catch (err) { console.error(err); }
  };

  const fetchAddons = async () => {
    try {
      const { data } = await supabase.from('options').select('*').order('sort_order', { ascending: true });
      if (data) setProductAddons(data);
    } catch (err) { console.error(err); }
  };

  const fetchStoreStatus = async () => {
    try {
      const { data } = await supabase.from('store_config').select('value').eq('key', 'store_status').single();
      if (data && data.value) setStoreStatus(data.value as any);
    } catch (err) { console.error(err); }
  };

  const refreshData = () => {
    Promise.all([
      fetchProducts(),
      fetchDeliveryFees(),
      fetchAddons(),
      fetchStoreStatus()
    ]);
  };

  useEffect(() => {
    if (session) {
      refreshData();

      // Real-time synchronization for admin dashboard catalog data
      const channel = supabase
        .channel('admin-catalog-sync')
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
            fetchProducts();
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'store_config', filter: 'key=eq.store_status' },
          (payload) => {
            if (payload.new && (payload.new as any).value) {
              setStoreStatus((payload.new as any).value);
            }
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [session]);

  // Session enforcement effect
  useEffect(() => {
    if (!session) {
      setActiveSession(null);
      return;
    }

    const userId = session.user.id;
    let localDeviceId = localStorage.getItem('admin_device_id');
    if (!localDeviceId) {
      localDeviceId = Math.random().toString(36).substring(2) + Date.now().toString(36);
      localStorage.setItem('admin_device_id', localDeviceId);
    }

    const getDeviceName = () => {
      const ua = navigator.userAgent;
      if (ua.includes('iPhone')) return 'iPhone';
      if (ua.includes('Android')) return 'Android';
      if (ua.includes('Windows')) return 'Windows PC';
      if (ua.includes('Macintosh')) return 'Mac';
      return 'Navegador';
    };

    const deviceName = getDeviceName();
    const configKey = `admin_session_${userId}`;

    const updateDB = async () => {
      const sessionData: AdminSession = {
        deviceId: localDeviceId!,
        deviceName: deviceName,
        loggedInAt: new Date().toISOString()
      };

      const { error } = await supabase
        .from('store_config')
        .upsert({
          key: configKey,
          value: sessionData
        }, { onConflict: 'key' });

      if (!error) {
        setActiveSession(sessionData);
      }
    };

    updateDB();

    const channel = supabase
      .channel(`session-guard-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_config', filter: `key=eq.${configKey}` },
        (payload) => {
          const newData = payload.new as any;
          if (newData && newData.value && newData.value.deviceId !== localDeviceId) {
            showAlert('Dispositivo Duplicado', 'Sua conta foi acessada em outro dispositivo. Este acesso será encerrado.', 'devices')
              .then(() => supabase.auth.signOut());
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);


  // Dialog Functions
  const showAlert = (title: string, message: string, icon = 'info') => {
    return new Promise<void>((resolve) => {
      setDialog({
        isOpen: true,
        title,
        message,
        type: 'alert',
        icon,
        onConfirm: () => { setDialog(prev => ({ ...prev, isOpen: false })); resolve(); },
        onCancel: () => { setDialog(prev => ({ ...prev, isOpen: false })); resolve(); },
        confirmText: 'Entendido'
      });
    });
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
        onConfirm: () => { setDialog(prev => ({ ...prev, isOpen: false })); resolve(true); },
        onCancel: () => { setDialog(prev => ({ ...prev, isOpen: false })); resolve(false); }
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

  const [printData, setPrintData] = useState<any>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('print') === 'order') {
      const savedData = localStorage.getItem('print_data');
      if (savedData) {
        const parsed = JSON.parse(savedData);
        if (parsed?.id && (!parsed.order_items || parsed.order_items.length === 0)) {
          supabase
            .from('order_items')
            .select('*')
            .eq('order_id', parsed.id)
            .then(({ data }) => {
              setPrintData({ ...parsed, order_items: data || [] });
              setTimeout(() => {
                window.print();
              }, 1000);
            });
        } else {
          setPrintData(parsed);
          // Dispara a impressão e fecha a aba logo após (opcional, mas comum em PDVs)
          setTimeout(() => {
            window.print();
          }, 1000);
        }
      }
    }
  }, []);

  if (printData) {
    return <PrintView order={printData} />;
  }

  if (!session) {
    return (
      <>
        <Login onLogin={() => { }} />
        <CustomDialog config={dialog} />
      </>
    );
  }

  return (
    <div className="bg-dark-bg min-h-screen text-white">
      <Editor
        onBack={() => { }}
        products={products}
        onRefresh={refreshData}
        deliveryFees={deliveryFees}
        addons={productAddons}
        storeStatus={storeStatus}
        onLogout={() => supabase.auth.signOut()}
        activeSession={activeSession}
        showAlert={showAlert}
        showConfirm={showConfirm}
        showPrompt={showPrompt}
      />
      <CustomDialog config={dialog} />
    </div>
  );
}

const PrintView: React.FC<{ order: any }> = ({ order }) => {
  useEffect(() => {
    // Garante que o fundo da página seja branco para impressão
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
        {order.order_items?.map((item: any, i: number) => {
          const itemOptions: string[] = Array.isArray(item.options)
            ? item.options.filter(Boolean)
            : [];
          return (
            <div key={i} style={{ marginBottom: '3px' }}>
              <div className="print-row print-bold">
                <span className="print-col-left">{item.quantity}x {escapeHtml(item.product_name)}</span>
                <span className="print-col-right">{formatCurrency(item.price_cents * item.quantity)}</span>
              </div>
              {itemOptions.length > 0 && (
                <div style={{ paddingLeft: '6px', marginTop: '1px' }}>
                  {itemOptions.map((opt: string, optIdx: number) => (
                    <div key={optIdx} style={{ fontSize: '6pt', lineHeight: '1.15', wordWrap: 'break-word' }}>
                      + {escapeHtml(String(opt))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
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
        <div>{escapeHtml(order.payment_method?.toUpperCase() || '')}</div>
        <div className="print-bold">STATUS: {escapeHtml(order.payment_status?.toUpperCase() || 'PENDENTE')}</div>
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
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={config.placeholder}
                className="w-full bg-dark-bg border border-white/10 rounded-xl py-3 px-4 text-sm text-white focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') config.onConfirm(inputValue);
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
            onClick={() => config.onConfirm(inputValue)}
            className={`flex-1 py-5 text-[10px] font-black uppercase tracking-widest transition-colors active:bg-primary/20 text-primary hover:bg-white/5`}
          >
            {config.confirmText || (config.type === 'confirm' ? 'Confirmar' : config.type === 'prompt' ? 'Salvar' : 'Entendido')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default App;
