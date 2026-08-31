import { zodResolver } from '@hookform/resolvers/zod';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Controller, useForm } from 'react-hook-form';
import {
  Image,
  ScrollView,
  StyleSheet,
  TextInput as NativeTextInput,
  View
} from 'react-native';
import { z } from 'zod';
import { HelperText, TextInput as PaperTextInput } from 'react-native-paper';
import { useAuth } from '@/auth/auth-provider';
import { ApiError } from '@/api/client';
import { AppText, Button } from '@/components/ui';
import { useState } from 'react';

const schema = z.object({
  identifier: z.string().trim().min(1, 'Informe usuário ou e-mail.'),
  password: z.string().min(1, 'Informe a senha.')
});
type Values = z.infer<typeof schema>;

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const { control, handleSubmit, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { identifier: '', password: '' }
  });
  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await signIn(values.identifier, values.password);
    } catch (error) {
      setServerError(error instanceof ApiError ? error.message : 'Não foi possível entrar.');
    }
  });
  return (
    <LinearGradient colors={['#04191D', '#090D10', '#111315']} style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="always"
      >
        <View style={styles.orbPrimary} />
        <View style={styles.orbSecondary} />
        <View style={styles.shell}>
          <Image
            source={require('../../assets/images/allterus-wordmark-light.png')}
            resizeMode="contain"
            style={styles.logo}
            accessibilityLabel="Helpdesk"
          />
          <View style={styles.heading}>
            <AppText style={styles.title}>Acesse sua conta</AppText>
            <AppText style={styles.subtitle}>
              Sua central de atendimentos, onde você estiver.
            </AppText>
          </View>
          {serverError ? (
            <View style={styles.error}>
              <Ionicons name="alert-circle" size={20} color="#FCA5A5" />
              <AppText style={{ color: '#FCA5A5' }}>{serverError}</AppText>
            </View>
          ) : null}
          <View style={styles.form}>
            <Controller
              control={control}
              name="identifier"
              render={({ field, fieldState }) => (
                <View style={styles.fieldGroup}>
                  <AppText style={styles.fieldLabel}>Usuário ou e-mail</AppText>
                  <PaperTextInput
                    mode="outlined"
                    placeholder="Digite seu usuário ou e-mail"
                    defaultValue={field.value}
                    render={(inputProps) => (
                      <NativeTextInput {...inputProps} value={undefined} />
                    )}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    error={Boolean(fieldState.error)}
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    autoComplete="username"
                    returnKeyType="next"
                    textColor="#F5F7F8"
                    outlineColor="#3D4448"
                    activeOutlineColor="#65F58D"
                    cursorColor="#65F58D"
                    selectionColor="#65F58D"
                    style={styles.loginInput}
                    outlineStyle={styles.loginInputOutline}
                    left={
                      <PaperTextInput.Icon
                        icon="account-outline"
                        color="#929A9E"
                        rippleColor="transparent"
                        style={styles.inputIcon}
                      />
                    }
                  />
                  {fieldState.error?.message ? (
                    <HelperText type="error" visible padding="none" style={styles.inputError}>
                      {fieldState.error.message}
                    </HelperText>
                  ) : null}
                </View>
              )}
            />
            <Controller
              control={control}
              name="password"
              render={({ field, fieldState }) => (
                <View style={styles.fieldGroup}>
                  <AppText style={styles.fieldLabel}>Senha</AppText>
                  <PaperTextInput
                    mode="outlined"
                    placeholder="Digite sua senha"
                    defaultValue={field.value}
                    render={(inputProps) => (
                      <NativeTextInput {...inputProps} value={undefined} />
                    )}
                    onChangeText={field.onChange}
                    onBlur={field.onBlur}
                    error={Boolean(fieldState.error)}
                    secureTextEntry={!visible}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    autoCorrect={false}
                    spellCheck={false}
                    onSubmitEditing={submit}
                    textColor="#F5F7F8"
                    outlineColor="#3D4448"
                    activeOutlineColor="#65F58D"
                    cursorColor="#65F58D"
                    selectionColor="#65F58D"
                    style={styles.loginInput}
                    outlineStyle={styles.loginInputOutline}
                    left={
                      <PaperTextInput.Icon
                        icon="lock-outline"
                        color="#929A9E"
                        rippleColor="transparent"
                        style={styles.inputIcon}
                      />
                    }
                    right={
                      <PaperTextInput.Icon
                        icon={visible ? 'eye-off-outline' : 'eye-outline'}
                        color="#B8C0C4"
                        accessibilityLabel={visible ? 'Ocultar senha' : 'Mostrar senha'}
                        forceTextInputFocus={false}
                        rippleColor="rgba(101,245,141,.14)"
                        style={styles.inputIcon}
                        onPress={() => setVisible((value) => !value)}
                      />
                    }
                  />
                  {fieldState.error?.message ? (
                    <HelperText type="error" visible padding="none" style={styles.inputError}>
                      {fieldState.error.message}
                    </HelperText>
                  ) : null}
                </View>
              )}
            />
            <Button
              label="Entrar no Helpdesk"
              variant="brand"
              icon="log-in-outline"
              onPress={submit}
              loading={formState.isSubmitting}
            />
          </View>
          <View style={styles.secureRow}>
            <Ionicons name="shield-checkmark-outline" size={17} color="#65F58D" />
            <AppText style={styles.secureText}>
              Sessão protegida e tokens criptografados
            </AppText>
          </View>
          <Image
            source={require('../../assets/images/nivel3-signature.png')}
            resizeMode="contain"
            style={styles.signature}
            accessibilityLabel="Nível 3"
          />
        </View>
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    overflow: 'hidden'
  },
  orbPrimary: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(101,245,141,.08)',
    top: -110,
    right: -100
  },
  orbSecondary: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 120,
    backgroundColor: 'rgba(13,110,253,.08)',
    bottom: -100,
    left: -90
  },
  shell: {
    width: '94%',
    alignSelf: 'center',
    maxWidth: 450,
    backgroundColor: 'rgba(17,19,21,.94)',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#343B3E',
    padding: 26,
    gap: 18,
    shadowColor: '#000000',
    shadowOpacity: 0.42,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 }
  },
  logo: { width: 230, height: 80, alignSelf: 'center' },
  heading: { gap: 7 },
  title: {
    color: '#F5F7F8',
    fontSize: 31,
    lineHeight: 36,
    fontWeight: '900',
    letterSpacing: -0.8
  },
  subtitle: { color: '#A6AAAD', fontSize: 14, lineHeight: 20 },
  form: { gap: 13 },
  fieldGroup: { gap: 7 },
  fieldLabel: { color: '#D5D9DB', fontSize: 14, lineHeight: 18, fontWeight: '800' },
  loginInput: { minHeight: 56, fontSize: 15, backgroundColor: '#181B1D' },
  loginInputOutline: { borderRadius: 12 },
  inputIcon: { backgroundColor: 'transparent', margin: 0 },
  inputError: { color: '#FCA5A5', marginTop: -3 },
  error: {
    backgroundColor: '#351618',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#7F1D1D',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  secureRow: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 7 },
  secureText: { color: '#8F999E', fontSize: 11, fontWeight: '600' },
  signature: { width: 84, height: 38, alignSelf: 'center', opacity: 0.86 }
});
