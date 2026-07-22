'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/context/AuthContext'
import api from '@/lib/api/axios'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Eye, EyeOff, Loader2, Zap } from 'lucide-react'

export default function LoginPage() {
  const { login } = useAuth()
  const router = useRouter()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)

  const fillDemo = (role: 'admin' | 'employee') => {
    setForm({
      email: role === 'admin' ? 'demo.admin@hrportal.com' : 'demo.employee@hrportal.com',
      password: role === 'admin' ? 'Admin@123' : 'Employee@123',
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', form)
      login(data.token, data.user)

      if (data.user.password_reset_required) {
        router.replace('/change-password')
        return
      }

      const role = data.user.role
      if (role === 'super_admin') router.replace('/super-admin/dashboard')
      else if (role === 'admin') router.replace('/admin/dashboard')
      else router.replace('/employee/dashboard')
    } catch (err: any) {
      toast.error(err.response?.data?.msg || 'Invalid credentials')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="shadow-md">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl">Welcome back</CardTitle>
        <CardDescription>Sign in to your HR Portal account</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email address</Label>
            <Input id="email" type="email" placeholder="you@company.com" required
              value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">Password</Label>
              <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                Forgot password?
              </Link>
            </div>
            <div className="relative">
              <Input id="password" type={showPass ? 'text' : 'password'} placeholder="••••••••" required
                value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} className="pr-10" />
              <button type="button" onClick={() => setShowPass(!showPass)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <Button type="submit" className="w-full" disabled={loading}>
            {loading && <Loader2 size={15} className="animate-spin mr-2" />}
            Sign in
          </Button>
        </form>

        <div className="mt-5 space-y-2">
          <div className="flex items-center gap-2">
            <div className="h-px flex-1 bg-border" />
            <span className="text-[11px] text-muted-foreground">Try a demo account</span>
            <div className="h-px flex-1 bg-border" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs h-9" onClick={() => fillDemo('admin')}>
              <Zap size={12} className="text-amber-500" /> Demo Admin
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5 text-xs h-9" onClick={() => fillDemo('employee')}>
              <Zap size={12} className="text-blue-500" /> Demo Employee
            </Button>
          </div>
          <p className="text-[10px] text-center text-muted-foreground">Read-only access · no data can be modified</p>
        </div>

        {/* // <p className="mt-4 text-center text-xs text-muted-foreground">
        //   First time setup?{' '}
        //   <Link href="/setup" className="font-medium text-foreground hover:underline">
        //     Create Super Admin
        //   </Link>
        // </p> */}
      </CardContent>
    </Card>
  )
}
