import { getUser, signInDemo, signInWithEmail, signInWithGoogle } from '../lib/auth';
import { isDemo } from '../lib/supabase';
import { navigate, queryParam, type Page } from '../router';
import { h, icon, toast } from '../ui/dom';

const login: Page = async (el) => {
  const next = queryParam('next') || '/tong';
  if (getUser()) {
    navigate(next);
    return;
  }
  el.classList.add('page-paper');

  const email = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email', placeholder: 'email@cua-ban.vn', 'aria-label': 'Email' });
  const sent = h('p', { class: 'muted', hidden: true });
  const submit = h('button', { class: 'btn btn--gold btn--block', type: 'submit' }, 'Gửi liên kết đăng nhập');
  const form = h('form', { class: 'stack' }, email, submit, sent);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      await signInWithEmail(email.value.trim(), next);
      sent.hidden = false;
      sent.textContent = `Đã gửi liên kết tới ${email.value.trim()}. Mở email và bấm vào liên kết để vào chùa.`;
    } catch (err) {
      toast((err as Error).message || 'Không gửi được email, thử lại sau.', 'error');
    } finally {
      submit.disabled = false;
    }
  });

  const demoName = h('input', { type: 'text', maxlength: 40, placeholder: 'Pháp danh / tên của bạn', 'aria-label': 'Tên hiển thị' });
  const demoForm = h('form', { class: 'stack' }, demoName, h('button', { class: 'btn btn--gold btn--block', type: 'submit' }, 'Vào chùa (chế độ demo)'));
  demoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    signInDemo(demoName.value);
    navigate(next);
  });

  el.append(
    h('section', { class: 'card login' },
      h('div', { class: 'login__seal' }, icon('lotus', 'ic ic--xl')),
      h('h1', null, 'Đăng nhập'),
      h('p', { class: 'muted' }, 'Đăng nhập để chọn tông phái, vãn cảnh các ngôi chùa, thắp hương và gửi lời nguyện.'),
      isDemo
        ? [h('p', { class: 'note' }, 'Chưa cấu hình Supabase — đang chạy chế độ demo, dữ liệu chỉ lưu trên máy này.'), demoForm]
        : [
            h('button', { class: 'btn btn--light btn--block', onclick: () => signInWithGoogle(next).catch((e) => toast(e.message, 'error')) }, 'Tiếp tục với Google'),
            h('div', { class: 'divider' }, h('span', null, 'hoặc')),
            form,
          ],
    ),
  );
};

export default login;
