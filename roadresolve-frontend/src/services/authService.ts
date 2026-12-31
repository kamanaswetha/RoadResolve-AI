import axios from 'axios'
import { apiClient, getApiErrorMessage } from './apiClient'
import type { AdminSessionResponse, AdminTokenResponse } from '../types/report'

export interface AuthServiceResult<T> {
  data: T | null
  error: string | null
  statusCode?: number
}

export async function loginAdminApi(
  username: string,
  password: string,
): Promise<AuthServiceResult<AdminTokenResponse>> {
  try {
    const response = await apiClient.post<AdminTokenResponse>('/auth/login', {
      username: username.trim(),
      password,
    })
    return {
      data: response.data,
      error: null,
      statusCode: response.status,
    }
  } catch (error) {
    const statusCode = axios.isAxiosError(error) ? error.response?.status : undefined
    return {
      data: null,
      error: getApiErrorMessage(error),
      statusCode,
    }
  }
}

export async function logoutAdminApi(): Promise<void> {
  try {
    await apiClient.post('/auth/logout')
  } catch {
    // Even if the token already expired or network failed, local in-memory state clears.
  }
}

export async function verifyAdminSessionApi(): Promise<
  AuthServiceResult<AdminSessionResponse>
> {
  try {
    const response = await apiClient.get<AdminSessionResponse>('/auth/me')
    return {
      data: response.data,
      error: null,
      statusCode: response.status,
    }
  } catch (error) {
    const statusCode = axios.isAxiosError(error) ? error.response?.status : undefined
    return {
      data: null,
      error: getApiErrorMessage(error),
      statusCode,
    }
  }
}
