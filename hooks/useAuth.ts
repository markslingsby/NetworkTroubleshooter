import { useEffect, useState, useCallback } from 'react';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { supabase } from '@/lib/supabase';
import type { AuthState, UserProfile } from '@/types';
import type { Session, User } from '@supabase/supabase-js';

// Required for OAuth redirect
WebBrowser.maybeCompleteAuthSession();

const initialState: AuthState = {
  user: null,
  session: null,
  isLoading: true,
  isAuthenticated: false,
};

// Convert Supabase User to our UserProfile type
function userToProfile(user: User): UserProfile {
  return {
    id: user.id,
    email: user.email || null,
    displayName:
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.email?.split('@')[0] ||
      null,
    createdAt: user.created_at,
  };
}

export function useAuth() {
  const [state, setState] = useState<AuthState>(initialState);

  // Update state from session
  const updateStateFromSession = useCallback((session: Session | null) => {
    if (session?.user) {
      setState({
        user: userToProfile(session.user),
        session: {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
        },
        isLoading: false,
        isAuthenticated: true,
      });
    } else {
      setState({
        user: null,
        session: null,
        isLoading: false,
        isAuthenticated: false,
      });
    }
  }, []);

  // Initialize auth state
  useEffect(() => {
    // Get current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      updateStateFromSession(session);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      updateStateFromSession(session);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [updateStateFromSession]);

  // Sign in with Google OAuth
  const signInWithGoogle = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, isLoading: true }));

      // Use the custom URL scheme for native app
      const redirectUri = 'networktroubleshooter://auth/callback';
      console.log('OAuth redirect URI:', redirectUri);

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUri,
          skipBrowserRedirect: true,
        },
      });

      if (error) {
        throw error;
      }

      if (data?.url) {
        const result = await WebBrowser.openAuthSessionAsync(
          data.url,
          redirectUri
        );

        if (result.type === 'success') {
          // Parse tokens from the URL
          const url = result.url;
          let accessToken: string | null = null;
          let refreshToken: string | null = null;

          // Try hash fragment first (implicit flow)
          if (url.includes('#')) {
            const hashParams = new URLSearchParams(url.split('#')[1]);
            accessToken = hashParams.get('access_token');
            refreshToken = hashParams.get('refresh_token');
          }

          // Try query params (PKCE flow)
          if (!accessToken && url.includes('?')) {
            const queryParams = new URLSearchParams(url.split('?')[1].split('#')[0]);
            accessToken = queryParams.get('access_token');
            refreshToken = queryParams.get('refresh_token');
          }

          if (accessToken && refreshToken) {
            const { data: sessionData, error: sessionError } =
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });

            if (sessionError) {
              throw sessionError;
            }

            updateStateFromSession(sessionData.session);
          } else {
            console.log('No tokens found in redirect URL:', url);
          }
        }
      }
    } catch (error) {
      console.error('Google sign in error:', error);
      setState((prev) => ({ ...prev, isLoading: false }));
      throw error;
    }
  }, [updateStateFromSession]);

  // Sign out
  const signOut = useCallback(async () => {
    try {
      setState((prev) => ({ ...prev, isLoading: true }));
      const { error } = await supabase.auth.signOut();
      if (error) {
        throw error;
      }
      setState({
        user: null,
        session: null,
        isLoading: false,
        isAuthenticated: false,
      });
    } catch (error) {
      console.error('Sign out error:', error);
      setState((prev) => ({ ...prev, isLoading: false }));
      throw error;
    }
  }, []);

  // Refresh session
  const refreshSession = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.refreshSession();
      if (error) {
        throw error;
      }
      updateStateFromSession(data.session);
    } catch (error) {
      console.error('Refresh session error:', error);
      throw error;
    }
  }, [updateStateFromSession]);

  return {
    ...state,
    signInWithGoogle,
    signOut,
    refreshSession,
  };
}

// Hook to require authentication
export function useRequireAuth() {
  const auth = useAuth();

  return {
    ...auth,
    isReady: !auth.isLoading,
    shouldRedirect: !auth.isLoading && !auth.isAuthenticated,
  };
}
