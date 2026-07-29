const fs = require('fs');
const content = fs.readFileSync('src/store.tsx', 'utf8');

const updated = content.replace(
  'const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);',
  `const [manpowerList, setManpowerList] = useState<Manpower[]>(mockManpower);

  // Fetch real data from Backend / Supabase
  React.useEffect(() => {
    // Simulasi pengambilan data berdasar Role user.
    // Di aplikasi nyata, token/role dikirim melalui header Authorization atau cookies.
    fetch('/api/manpower', {
      headers: {
        'x-user-role': 'Super Admin' // Hardcoded for demo, normally dynamic based on auth context
      }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setManpowerList(data);
        }
      })
      .catch((err) => console.error('Failed to fetch from DB', err));
  }, []);`
);

fs.writeFileSync('src/store.tsx', updated);
